// Pure report sanitization and GitHub issue draft helpers.
// Used by the background service worker, the report page, and Node tests.
// Never receives API keys: callers pass only public status fields.

export const REPORT_SCHEMA = 1;
export const ISSUE_REPO = "gouravrockstar09-cloud/compose-copilot";
export const ISSUE_URL_LIMIT = 7000;

export const SYMPTOM_LABELS = {
  compose_not_found: "Compose box not found",
  wrong_compose_target: "Sparkle attached to wrong element",
  thread_not_detected: "Thread not detected",
  subject_not_found: "Subject field not found",
  subject_insert_failed: "Subject insert failed",
  insert_failed: "Draft insert failed",
  undo_failed: "Draft undo failed",
  adapter_missing: "Adapter not active on this page",
  manual_report: "Problem report",
  provider_error: "Model request failed",
  unknown: "Compose Copilot issue",
};

const ADAPTER_LABELS = {
  gmail: "Gmail",
  roundcube: "Roundcube",
  "roundcube-builtin": "Roundcube",
  "roundcube-custom": "Roundcube",
  generic: "Generic webmail",
  outlook: "Outlook Web",
  none: "Site report",
};

const PRIVATE_KEY_RE =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const KEY_RE =
  /\b(?:oc_sk_[A-Za-z0-9_-]{8,}|sk-or-v1-[A-Za-z0-9_-]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const LONG_TOKEN_RE = /\b[A-Za-z0-9+/=_-]{32,}\b/g;
const UUID_RE =
  /\b[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\b/gi;
const LONG_DIGITS_RE = /\b\d{10,}\b/g;

function pickString(value, max = 200) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function pickRawString(value, max = 400) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

function pickSlug(value, max = 40) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, max);
}

function pickBool(value) {
  return typeof value === "boolean" ? value : undefined;
}

function pickNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function pickRect(rect) {
  if (!rect || typeof rect !== "object") return undefined;
  const w = pickNumber(rect.w);
  const h = pickNumber(rect.h);
  if (w === undefined && h === undefined) return undefined;
  return {
    w: Math.max(0, Math.round(w || 0)),
    h: Math.max(0, Math.round(h || 0)),
  };
}

function sanitizePath(pathname) {
  const text = String(pathname || "/");
  return (
    text
      .split("/")
      .map((part) => {
        if (!part) return "";
        if (
          part.length > 24 ||
          /^[a-f0-9-]{16,}$/i.test(part) ||
          /^\d{5,}$/.test(part)
        ) {
          return ":id";
        }
        return part.replace(/[^A-Za-z0-9._~-]/g, "");
      })
      .join("/")
      .slice(0, 120) || "/"
  );
}

export function sanitizeUrl(value) {
  const text = pickRawString(value, 1000);
  if (!text) return "";
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "[redacted-url]";
    return `${url.protocol}//${url.host}${sanitizePath(url.pathname)}`;
  } catch {
    return "[redacted-url]";
  }
}

export function redactText(value) {
  let text = String(value ?? "");
  if (!text) return "";
  text = text.replace(PRIVATE_KEY_RE, "[redacted-private-key]");
  text = text.replace(KEY_RE, "[redacted-key]");
  text = text.replace(BEARER_RE, "Bearer [redacted-token]");
  text = text.replace(EMAIL_RE, "[redacted-email]");
  text = text.replace(/\bhttps?:\/\/[^\s<>"')\]]+/gi, (match) => sanitizeUrl(match));
  text = text.replace(UUID_RE, "[redacted-id]");
  text = text.replace(LONG_TOKEN_RE, (match) => {
    // Keep readable UI words such as long hyphenated labels; redact opaque tokens.
    if (/^[A-Za-z]+(?:[-_][A-Za-z]+)+$/.test(match) && match.length < 64) {
      return match;
    }
    return "[redacted-id]";
  });
  text = text.replace(LONG_DIGITS_RE, "[redacted-id]");
  return text;
}

const SKIP_KEYS = /^(?:apiKey|api_key|authorization|password|secret|passwd)$/i;

export function redactDeep(value, depth = 0, seen = new WeakSet()) {
  if (depth > 16) return "[truncated]";
  if (typeof value === "string") {
    return redactText(value).slice(0, 4000);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0;
  }
  if (typeof value === "boolean" || value === null) return value;
  if (value === undefined) return undefined;
  if (typeof value !== "object") return pickString(value, 200);
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  if (Array.isArray(value)) {
    return value
      .slice(0, 220)
      .map((item) => redactDeep(item, depth + 1, seen));
  }
  const out = {};
  let count = 0;
  for (const [key, child] of Object.entries(value)) {
    if (count >= 120) break;
    if (SKIP_KEYS.test(key)) continue;
    const cleanKey = String(key).replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 60);
    if (!cleanKey) continue;
    const next = redactDeep(child, depth + 1, seen);
    if (next !== undefined) {
      out[cleanKey] = next;
      count += 1;
    }
  }
  return out;
}

export function sanitizeHost(value) {
  let host = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .replace(/[^a-z0-9.-]/g, "");
  host = host.replace(/^\.+|\.+$/g, "").slice(0, 253);
  return host || "unknown-site";
}

export function parseBrowser(userAgent) {
  const ua = String(userAgent || "");
  let name = "Chrome";
  let major = "";
  const edge = ua.match(/\bEdg\/(\d+)/);
  const chrome = ua.match(/\b(?:Chrome|Chromium)\/(\d+)/);
  if (edge) {
    name = "Edge";
    major = edge[1];
  } else if (chrome) {
    major = chrome[1];
  } else {
    const generic = ua.match(/\b(?:Firefox|Version)\/(\d+)/);
    if (generic) {
      name = "Browser";
      major = generic[1];
    } else {
      name = "Unknown";
    }
  }
  let os = "Unknown";
  if (/Windows NT 10/i.test(ua)) os = "Windows";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";
  return { name, major: String(major).slice(0, 8), os };
}

function sanitizeBrowser(raw, userAgent) {
  if (userAgent) return parseBrowser(userAgent);
  if (raw && typeof raw === "object") {
    return {
      name: pickString(raw.name || "Unknown", 20),
      major: pickString(raw.major, 8),
      os: pickString(raw.os || "Unknown", 20),
    };
  }
  return parseBrowser("");
}

function sanitizeStringArray(value, maxItems, maxChars) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((item) => pickString(item, maxChars))
    .filter(Boolean);
}

function sanitizeCandidates(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 24).map((raw) => {
    const item = raw && typeof raw === "object" ? raw : {};
    const out = {};
    if (item.selector) out.selector = pickString(item.selector, 160);
    const tag = pickSlug(item.tag, 20);
    if (tag) out.tag = tag;
    if (item.role) out.role = pickString(item.role, 30);
    if (item.ariaLabel) out.ariaLabel = pickString(item.ariaLabel, 100);
    if (item.placeholder) out.placeholder = pickString(item.placeholder, 80);
    if (item.name) out.name = pickString(item.name, 60);
    if (item.type) out.type = pickString(item.type, 30);
    if (item.id) out.id = pickString(item.id, 80);
    if (Array.isArray(item.classes) || Array.isArray(item.classTokens)) {
      out.classes = sanitizeStringArray(
        item.classes || item.classTokens,
        6,
        40
      );
    }
    if (item.contenteditable !== undefined) {
      out.contenteditable = pickString(item.contenteditable, 20) || true;
    }
    if (pickNumber(item.score) !== undefined) out.score = Math.round(item.score);
    if (pickBool(item.accepted) !== undefined) out.accepted = item.accepted;
    if (Array.isArray(item.reasons)) {
      out.reasons = sanitizeStringArray(item.reasons, 8, 40);
    }
    if (pickBool(item.visible) !== undefined) out.visible = item.visible;
    const rect = pickRect(item.rect);
    if (rect) out.rect = rect;
    return out;
  });
}

function sanitizeDetection(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  const candidates = sanitizeCandidates(src.candidates);
  if (candidates.length) out.candidates = candidates;
  if (src.composeRootMatched) {
    out.composeRootMatched = pickString(src.composeRootMatched, 140);
  }
  if (src.subject && typeof src.subject === "object") {
    out.subject = {
      found: Boolean(src.subject.found),
      blank: Boolean(src.subject.blank),
    };
    if (src.subject.selector) {
      out.subject.selector = pickString(src.subject.selector, 140);
    }
  }
  if (pickBool(src.sendButtonFound) !== undefined) {
    out.sendButtonFound = src.sendButtonFound;
  }
  if (src.thread && typeof src.thread === "object") {
    out.thread = {
      source: pickSlug(src.thread.source || "none", 30),
      messageCount: Math.max(0, Math.round(pickNumber(src.thread.messageCount) || 0)),
      chars: Math.max(0, Math.round(pickNumber(src.thread.chars) || 0)),
      draftSoFarChars: Math.max(0, Math.round(pickNumber(src.thread.draftSoFarChars) || 0)),
      quoteBoundary: pickSlug(src.thread.quoteBoundary || "none", 30),
    };
  }
  if (Array.isArray(src.notes)) out.notes = sanitizeStringArray(src.notes, 8, 80);
  return out;
}

function sanitizeSession(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  const allowedStrings = {
    state: 30,
    editorKind: 30,
    threadSource: 30,
    quoteBoundary: 30,
    insertMethod: 30,
    lastAction: 40,
    lastError: 300,
  };
  for (const [key, max] of Object.entries(allowedStrings)) {
    if (src[key] !== undefined) out[key] = pickString(src[key], max);
  }
  const allowedNumbers = {
    messageCount: 1000,
    threadChars: 1000000,
    draftSoFarChars: 100000,
    lastStartMs: 600000,
    lastTotalMs: 600000,
  };
  for (const key of Object.keys(allowedNumbers)) {
    if (src[key] !== undefined && pickNumber(src[key]) !== undefined) {
      out[key] = Math.max(0, Math.round(src[key]));
    }
  }
  for (const key of [
    "insertAttempted",
    "insertSucceeded",
    "undoAttempted",
    "undoSucceeded",
    "subjectFound",
    "subjectBlank",
    "forward",
  ]) {
    if (pickBool(src[key]) !== undefined) out[key] = src[key];
  }
  return out;
}

const TRACE_BAD_KEY =
  /^(?:text|body|draft|subject|prompt|content|value|apiKey|key|token|password|snippet|html)$/i;

function sanitizeTrace(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-80).map((entry) => {
    const src = entry && typeof entry === "object" ? entry : {};
    const out = {
      t: Math.max(0, Math.round(pickNumber(src.t) || 0)),
      event: pickSlug(src.event || "event", 60) || "event",
    };
    let added = 0;
    for (const [key, value] of Object.entries(src)) {
      if (key === "t" || key === "event" || added >= 6) continue;
      if (TRACE_BAD_KEY.test(key)) continue;
      const cleanKey = key.replace(/[^A-Za-z0-9_]/g, "").slice(0, 30);
      if (!cleanKey) continue;
      if (typeof value === "boolean") out[cleanKey] = value;
      else if (pickNumber(value) !== undefined) out[cleanKey] = Math.round(value * 100) / 100;
      else if (typeof value === "string") out[cleanKey] = pickString(value, 80);
      else if (Array.isArray(value)) out[cleanKey] = `count:${value.length}`;
      else continue;
      added += 1;
    }
    return out;
  });
}

function sanitizeDomNode(raw, depth, budget) {
  if (!raw || typeof raw !== "object" || depth > 12 || budget.left <= 0) {
    budget.truncated = true;
    return null;
  }
  const tag = pickSlug(raw.tag, 24);
  if (!tag || ["script", "style", "noscript", "template", "path", "svg", "meta", "link"].includes(tag)) {
    return null;
  }
  budget.left -= 1;
  const node = { tag };
  if (raw.id) node.id = pickString(raw.id, 80);
  if (Array.isArray(raw.classes) || Array.isArray(raw.classTokens)) {
    const classes = sanitizeStringArray(raw.classes || raw.classTokens, 6, 40);
    if (classes.length) node.classes = classes;
  }
  if (raw.role) node.role = pickString(raw.role, 30);
  if (raw.ariaLabel) node.ariaLabel = pickString(raw.ariaLabel, 100);
  if (raw.placeholder) node.placeholder = pickString(raw.placeholder, 80);
  if (raw.contenteditable !== undefined && raw.contenteditable !== false) {
    node.contenteditable = pickString(raw.contenteditable, 20) || true;
  }
  if (raw.dataTestid) node.dataTestid = pickString(raw.dataTestid, 80);
  if (raw.type) node.type = pickString(raw.type, 30);
  if (raw.name) node.name = pickString(raw.name, 60);
  if (pickBool(raw.visible) !== undefined) node.visible = raw.visible;
  if (pickBool(raw.hidden) !== undefined) node.hidden = raw.hidden;
  if (pickBool(raw.disabled) !== undefined) node.disabled = raw.disabled;
  const rect = pickRect(raw.rect);
  if (rect) node.rect = rect;
  if (raw.src) node.src = sanitizeUrl(raw.src);
  if (pickBool(raw.frameAccessible) !== undefined) {
    node.frameAccessible = raw.frameAccessible;
  }
  if (Array.isArray(raw.children)) {
    const children = [];
    for (const child of raw.children.slice(0, 18)) {
      if (budget.left <= 0) {
        budget.truncated = true;
        break;
      }
      const clean = sanitizeDomNode(child, depth + 1, budget);
      if (clean) children.push(clean);
    }
    if (children.length) node.children = children;
  }
  return node;
}

function sanitizeDom(raw, maxNodes = 200) {
  const src = raw && typeof raw === "object" ? raw : {};
  const budget = { left: maxNodes, truncated: false };
  let root = null;
  if (src.root && typeof src.root === "object") {
    root = sanitizeDomNode(src.root, 0, budget);
  } else if (Array.isArray(src.roots)) {
    const children = [];
    for (const item of src.roots.slice(0, 3)) {
      const clean = sanitizeDomNode(item, 1, budget);
      if (clean) children.push(clean);
    }
    if (children.length) root = { tag: "document", children };
  }
  if (!root) return null;
  return { root, truncated: Boolean(src.truncated || budget.truncated) };
}

function sanitizeFrames(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).map((frame) => {
    const src = frame && typeof frame === "object" ? frame : {};
    const out = {};
    if (src.src) out.src = sanitizeUrl(src.src);
    if (pickBool(src.sameOrigin) !== undefined) out.sameOrigin = src.sameOrigin;
    if (pickBool(src.accessible) !== undefined) out.accessible = src.accessible;
    if (pickBool(src.visible) !== undefined) out.visible = src.visible;
    const rect = pickRect(src.rect);
    if (rect) out.rect = rect;
    return out;
  });
}

function sanitizeBoolMap(value, max = 8) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out = {};
  let count = 0;
  for (const [key, val] of Object.entries(value)) {
    if (count >= max) break;
    if (typeof val !== "boolean") continue;
    out[pickSlug(key, 30) || "flag"] = val;
    count += 1;
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeProvider(raw, contextProvider) {
  const ctx = contextProvider && typeof contextProvider === "object" ? contextProvider : {};
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {
    id: pickString(ctx.id ?? src.id ?? "unknown", 40),
    label: pickString(ctx.label ?? src.label ?? "Unknown", 80),
    mode: (ctx.mode ?? src.mode) === "local" ? "local" : "cloud",
    model: pickString(ctx.model ?? src.model ?? "", 120),
    configured: Boolean(ctx.configured ?? src.configured),
    fallbackEnabled: Boolean(ctx.fallbackEnabled ?? src.fallbackEnabled),
    groundDrafts: Boolean(ctx.groundDrafts ?? src.groundDrafts),
    supportsVariants: Boolean(ctx.supportsVariants ?? src.supportsVariants),
  };
  const lastError = src.lastError;
  if (lastError && typeof lastError === "object") {
    const clean = {};
    if (lastError.code) clean.code = pickSlug(lastError.code, 40);
    if (lastError.message) clean.message = pickString(lastError.message, 300);
    if (Object.keys(clean).length) out.lastError = clean;
  }
  return out;
}

export function sanitizeReport(raw, context = {}) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const ctx = context && typeof context === "object" ? context : {};
  const site = src.site && typeof src.site === "object" ? src.site : {};
  const user = src.user && typeof src.user === "object" ? src.user : {};
  const providerStatus = ctx.provider && typeof ctx.provider === "object" ? ctx.provider : null;
  const provider = sanitizeProvider(src.provider, providerStatus);
  const extensions = src.extension && typeof src.extension === "object" ? src.extension : {};
  const report = {
    schema: REPORT_SCHEMA,
    generatedAt: new Date(ctx.now || Date.now()).toISOString(),
    source: pickSlug(src.source || "panel", 20) || "panel",
    symptom: pickSlug(src.symptom || "unknown", 40) || "unknown",
    adapter: pickSlug(src.adapter || "none", 30) || "none",
    profile: pickSlug(src.profile || "", 30),
    extension: {
      version: pickString(ctx.version || extensions.version || "", 30),
      browser: sanitizeBrowser(extensions.browser, ctx.userAgent),
      permissions: sanitizeStringArray(
        ctx.permissions || extensions.permissions,
        20,
        40
      ),
    },
    site: {
      host: sanitizeHost(site.host),
      lang: pickString(site.lang || "", 20),
      routeFlags: sanitizeBoolMap(site.routeFlags),
      frames: sanitizeFrames(site.frames),
      viewport: pickRect(site.viewport),
    },
    provider,
    detection: sanitizeDetection(src.detection),
    session: sanitizeSession(src.session),
    user: {
      whatHappened: pickString(user.whatHappened || "", 1000),
      expected: pickString(user.expected || "", 1000),
    },
  };
  if (site.viewport === undefined) delete report.site.viewport;
  if (!report.site.routeFlags) delete report.site.routeFlags;
  if (!report.site.frames.length) delete report.site.frames;
  if (!report.profile) delete report.profile;
  if (!report.extension.permissions.length) delete report.extension.permissions;
  if (!Object.keys(report.detection).length) delete report.detection;
  if (!Object.keys(report.session).length) delete report.session;
  if (!report.user.whatHappened) delete report.user.whatHappened;
  if (!report.user.expected) delete report.user.expected;
  const dom = sanitizeDom(src.dom);
  if (dom) report.dom = dom;
  const trace = sanitizeTrace(src.trace);
  if (trace.length) report.trace = trace;
  return redactDeep(report);
}

function attrString(node) {
  const parts = [];
  if (node.id) parts.push(`#${node.id}`);
  if (Array.isArray(node.classes) && node.classes.length) {
    parts.push(node.classes.slice(0, 3).map((c) => `.${c}`).join(""));
  }
  if (node.role) parts.push(`[role="${node.role}"]`);
  if (node.contenteditable) parts.push("[contenteditable]");
  if (node.ariaLabel) parts.push(`[aria-label="${node.ariaLabel}"]`);
  if (node.placeholder) parts.push(`[placeholder="${node.placeholder}"]`);
  if (node.dataTestid) parts.push(`[data-testid="${node.dataTestid}"]`);
  if (node.name) parts.push(`[name="${node.name}"]`);
  if (node.type) parts.push(`[type="${node.type}"]`);
  if (node.src) parts.push(`[src="${node.src}"]`);
  if (node.hidden) parts.push("[hidden]");
  if (node.disabled) parts.push("[disabled]");
  return parts.join("");
}

function candidateSelector(candidate) {
  if (candidate.selector) return candidate.selector;
  return `${candidate.tag || "node"}${attrString(candidate)}`;
}

function formatNodeLine(node) {
  let line = `${node.tag || "node"}${attrString(node)}`;
  if (node.visible === false) line += " (hidden)";
  if (node.rect && (node.rect.w || node.rect.h)) {
    line += ` {${node.rect.w}x${node.rect.h}}`;
  }
  if (node.frameAccessible !== undefined) {
    line += node.frameAccessible ? " (frame accessible)" : " (frame blocked)";
  }
  return line.replace(/\s+/g, " ").slice(0, 200);
}

function formatDomOutline(dom, maxNodes) {
  if (!dom || !dom.root || maxNodes <= 0) return [];
  const lines = [];
  const budget = { left: maxNodes, truncated: Boolean(dom.truncated) };
  const walk = (node, depth) => {
    if (!node || budget.left <= 0) {
      budget.truncated = true;
      return;
    }
    budget.left -= 1;
    lines.push(`${"  ".repeat(depth)}${formatNodeLine(node)}`);
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        if (budget.left <= 0) {
          budget.truncated = true;
          break;
        }
        walk(child, depth + 1);
      }
    }
  };
  walk(dom.root, 0);
  if (budget.truncated) lines.push("… truncated");
  return lines;
}

function formatTrace(trace, maxTrace) {
  if (!Array.isArray(trace) || !trace.length || maxTrace <= 0) return [];
  const list = trace.slice(-maxTrace);
  return list.map((entry) => {
    const details = Object.entries(entry)
      .filter(([k]) => k !== "t" && k !== "event")
      .slice(0, 4)
      .map(([k, v]) => `${k}=${typeof v === "string" ? `"${v}"` : v}`)
      .join(" ");
    return `- +${Math.round(entry.t || 0)}ms ${entry.event}${details ? ` · ${details}` : ""}`;
  });
}

function providerLine(provider) {
  if (!provider) return "Unknown";
  const parts = [provider.label || provider.id || "Unknown"];
  if (provider.model) parts.push(provider.model);
  parts.push(provider.mode === "local" ? "local" : "cloud");
  if (provider.configured === false) parts.push("not configured");
  if (provider.lastError?.code) parts.push(`error=${provider.lastError.code}`);
  return parts.join(" · ");
}

function writeDomLines(lines, node, depth, budget) {
  if (!node || budget.left <= 0) {
    budget.truncated = true;
    return;
  }
  budget.left -= 1;
  lines.push(`${"  ".repeat(depth)}${formatNodeLine(node)}`);
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (budget.left <= 0) {
        budget.truncated = true;
        break;
      }
      writeDomLines(lines, child, depth + 1, budget);
    }
  }
}

export const FULL_LAYOUT = {
  maxDom: 140,
  maxTrace: 50,
  maxCandidates: 18,
};

function normalizeLayout(layout) {
  return {
    maxDom: Math.max(0, Number(layout?.maxDom) || 0),
    maxTrace: Math.max(0, Number(layout?.maxTrace) || 0),
    maxCandidates: Math.max(0, Number(layout?.maxCandidates) || 0),
  };
}

export function buildIssueDraft(report, layout = FULL_LAYOUT) {
  const limits = normalizeLayout(layout);
  const adapterLabel =
    ADAPTER_LABELS[report.adapter] || report.adapter || "Site report";
  const symptom =
    SYMPTOM_LABELS[report.symptom] || report.symptom || "Compose Copilot issue";
  const host = report.site?.host || "unknown-site";
  const version = report.extension?.version || "dev";
  const title = `[${adapterLabel}] ${symptom} on ${host} (v${version})`.slice(0, 180);

  const lines = [];
  lines.push("### Summary");
  lines.push(`- Symptom: \`${report.symptom || "unknown"}\` (${symptom})`);
  lines.push(
    `- Site: \`${host}\` — remove this line if you prefer not to share it.`
  );
  const adapterParts = [adapterLabel];
  if (report.profile) adapterParts.push(`profile: ${report.profile}`);
  lines.push(`- Adapter: ${adapterParts.join(" · ")}`);
  const browser = report.extension?.browser || {};
  const browserText = [browser.name, browser.major, browser.os]
    .filter(Boolean)
    .join(" ");
  lines.push(
    `- Environment: Compose Copilot ${version}${browserText ? ` · ${browserText}` : ""}`
  );
  if (report.site?.lang) lines.push(`- Page language: \`${report.site.lang}\``);
  if (report.site?.routeFlags) {
    const flags = Object.entries(report.site.routeFlags)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ");
    if (flags) lines.push(`- Route flags: \`${flags}\``);
  }
  if (report.provider) lines.push(`- Provider: ${providerLine(report.provider)}`);
  if (report.provider?.lastError?.message) {
    lines.push(`- Provider error: ${report.provider.lastError.message}`);
  }
  if (report.source) lines.push(`- Report source: \`${report.source}\``);
  if (report.user?.whatHappened) {
    lines.push("");
    lines.push("### User note");
    lines.push(report.user.whatHappened);
  }
  if (report.user?.expected) {
    lines.push("");
    lines.push("**Expected:**");
    lines.push(report.user.expected);
  }

  // Detection evidence
  const detection = report.detection || {};
  const hasDetection =
    detection.candidates ||
    detection.composeRootMatched ||
    detection.subject ||
    detection.thread ||
    detection.sendButtonFound !== undefined ||
    detection.notes;
  if (hasDetection) {
    lines.push("");
    lines.push("### Detection");
    if (detection.composeRootMatched) {
      lines.push(`- Compose root: \`${detection.composeRootMatched}\``);
    }
    if (detection.subject) {
      lines.push(
        `- Subject: found=${Boolean(detection.subject.found)} blank=${Boolean(
          detection.subject.blank
        )}${
          detection.subject.selector
            ? ` selector=\`${detection.subject.selector}\``
            : ""
        }`
      );
    }
    if (detection.sendButtonFound !== undefined) {
      lines.push(`- Send button: found=${Boolean(detection.sendButtonFound)}`);
    }
    if (detection.thread) {
      const t = detection.thread;
      lines.push(
        `- Thread: source=${t.source} messages=${t.messageCount} chars=${t.chars} draftSoFar=${t.draftSoFarChars} quote=${t.quoteBoundary}`
      );
    }
    const candidates = Array.isArray(detection.candidates)
      ? detection.candidates
      : [];
    if (candidates.length && limits.maxCandidates > 0) {
      lines.push("- Candidate elements:");
      for (const candidate of candidates.slice(0, limits.maxCandidates)) {
        const mark = candidate.accepted ? "✓" : "✗";
        const reasons = Array.isArray(candidate.reasons)
          ? candidate.reasons.join(", ")
          : "";
        const score =
          typeof candidate.score === "number" ? ` score=${candidate.score}` : "";
        const size =
          candidate.rect && (candidate.rect.w || candidate.rect.h)
            ? ` ${candidate.rect.w}x${candidate.rect.h}`
            : "";
        lines.push(
          `  - ${mark} \`${candidateSelector(candidate)}\`${score}${size}${
            reasons ? ` — ${reasons}` : ""
          }`
        );
      }
      if (candidates.length > limits.maxCandidates) {
        lines.push(`  - … +${candidates.length - limits.maxCandidates} more`);
      }
    }
    if (Array.isArray(detection.notes) && detection.notes.length) {
      lines.push(`- Notes: ${detection.notes.join("; ")}`);
    }
  }

  // Session snapshot
  const session = report.session || {};
  const sessionEntries = Object.entries(session).filter(
    ([, v]) => v !== undefined && v !== ""
  );
  if (sessionEntries.length) {
    lines.push("");
    lines.push("### Session state");
    const chunks = [];
    for (const [key, value] of sessionEntries) {
      chunks.push(`${key}=${typeof value === "string" ? `"${value}"` : value}`);
    }
    lines.push(chunks.join(" · "));
  }

  // DOM outline
  if (report.dom?.root && limits.maxDom > 0) {
    const domLines = [];
    const budget = { left: limits.maxDom, truncated: Boolean(report.dom.truncated) };
    writeDomLines(domLines, report.dom.root, 0, budget);
    if (budget.truncated) domLines.push("… truncated");
    if (domLines.length) {
      lines.push("");
      lines.push("### DOM outline (structure only)");
      lines.push("```");
      lines.push(...domLines);
      lines.push("```");
    }
  }

  // Trace
  const traceLines = formatTrace(report.trace, limits.maxTrace);
  if (traceLines.length) {
    lines.push("");
    lines.push("### Trace");
    lines.push(...traceLines);
  }

  lines.push("");
  lines.push(
    "_Generated locally by Compose Copilot. No API keys, email text, drafts, subjects, sender/recipient details, or settings content are included._"
  );

  return { title, body: lines.join("\n") };
}

export function buildGitHubIssueUrl(title, body, repo = ISSUE_REPO) {
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent(
    title || "Compose Copilot issue"
  )}&body=${encodeURIComponent(body || "")}`;
}

export function buildIssueUrl(report) {
  const layouts = [
    { maxDom: 48, maxTrace: 20, maxCandidates: 10 },
    { maxDom: 24, maxTrace: 12, maxCandidates: 8 },
    { maxDom: 10, maxTrace: 6, maxCandidates: 5 },
    { maxDom: 0, maxTrace: 4, maxCandidates: 4 },
  ];
  for (let i = 0; i < layouts.length; i += 1) {
    const draft = buildIssueDraft(report, layouts[i]);
    const url = buildGitHubIssueUrl(draft.title, draft.body);
    if (url.length <= ISSUE_URL_LIMIT) {
      return {
        url,
        title: draft.title,
        body: draft.body,
        truncated: i > 0,
        layout: i,
      };
    }
  }
  const draft = buildIssueDraft(report, {
    maxDom: 0,
    maxTrace: 4,
    maxCandidates: 4,
  });
  return {
    url: null,
    title: draft.title,
    body: draft.body,
    truncated: true,
    layout: layouts.length,
  };
}

export function buildReportPayload(report) {
  const draft = buildIssueDraft(report, FULL_LAYOUT);
  return {
    title: draft.title,
    body: draft.body,
    soLong: buildGitHubIssueUrl(draft.title, draft.body).length > ISSUE_URL_LIMIT,
  };
}
