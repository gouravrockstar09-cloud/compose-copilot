(() => {
  "use strict";

  if (globalThis.__cc3PageDiag) return;

  const OWN_HOSTS =
    "[data-cc3-host], [data-cc2-host], [data-cc2rc-host]";
  const SKIP_TAGS = new Set([
    "script",
    "style",
    "noscript",
    "template",
    "svg",
    "path",
    "meta",
    "link",
  ]);
  const ATTRIBUTE_KEYS = [
    "role",
    "aria-label",
    "placeholder",
    "data-testid",
    "data-app-section",
    "type",
    "name",
  ];

  function scrubText(value, max = 160) {
    let text = String(value ?? "");
    text = text.replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      "[redacted-private-key]"
    );
    text = text.replace(
      /\b(?:oc_sk_[A-Za-z0-9_-]{8,}|sk-or-v1-[A-Za-z0-9_-]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,})\b/g,
      "[redacted-key]"
    );
    text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [redacted-token]");
    text = text.replace(
      /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
      "[redacted-email]"
    );
    text = text.replace(/\bhttps?:\/\/[^\s<>"')\]]+/gi, (match) => {
      try {
        const u = new URL(match);
        const path = u.pathname
          .split("/")
          .map((part) =>
            part && (part.length > 24 || /^[a-f0-9-]{16,}$/i.test(part) || /^\d{5,}$/.test(part))
              ? ":id"
              : part.replace(/[^A-Za-z0-9._~-]/g, "")
          )
          .join("/")
          .slice(0, 120);
        return `${u.protocol}//${u.host}${path}`;
      } catch {
        return "[redacted-url]";
      }
    });
    text = text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    return text.slice(0, max);
  }

  function parseBrowser(userAgent) {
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
    if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/CrOS/i.test(ua)) os = "ChromeOS";
    else if (/Linux/i.test(ua)) os = "Linux";
    return { name, major: String(major).slice(0, 8), os };
  }

  function sanitizeSrc(src) {
    if (!src) return "";
    try {
      const u = new URL(src, location.href);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return `${u.protocol}//${u.host}${u.pathname
        .split("/")
        .map((part) => (part.length > 24 || /^\d{5,}$/.test(part) ? ":id" : part))
        .join("/")
        .slice(0, 120)}`;
    } catch {
      return "";
    }
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    } catch {
      return false;
    }
  }

  function rectOf(el) {
    try {
      const rect = el.getBoundingClientRect();
      return {
        w: Math.max(0, Math.round(rect.width)),
        h: Math.max(0, Math.round(rect.height)),
      };
    } catch {
      return { w: 0, h: 0 };
    }
  }

  function attrsOf(el) {
    const out = {};
    for (const key of ATTRIBUTE_KEYS) {
      const value = el.getAttribute?.(key);
      if (value !== null && value !== undefined && value !== "") {
        out[key] = value;
      }
    }
    return out;
  }

  function classTokens(el) {
    const raw = String(el.getAttribute?.("class") || "");
    return raw
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6)
      .map((token) => scrubText(token, 40));
  }

  function isOwnNode(el) {
    return Boolean(el?.closest?.(OWN_HOSTS));
  }

  function isRecipientLike(el, attrs = attrsOf(el)) {
    const aria = String(attrs["aria-label"] || "").trim();
    if (/^(to|cc|bcc)\b/i.test(aria)) return true;
    if (/recipient|picker/i.test(aria)) return true;
    const role = String(attrs.role || el.getAttribute?.("role") || "").toLowerCase();
    if (role === "combobox") return true;
    if (el.closest?.('[role="combobox"]')) return true;
    const hay = [
      el.getAttribute?.("id"),
      el.getAttribute?.("class"),
      el.getAttribute?.("name"),
      el.getAttribute?.("data-testid"),
    ]
      .filter(Boolean)
      .join(" ");
    return /(?:picker|recipient|tokenfield|to[-_]?field|addressfield)/i.test(hay);
  }

  function isSearchLike(el, attrs = attrsOf(el)) {
    if (el instanceof HTMLInputElement && el.type === "search") return true;
    const role = String(attrs.role || el.getAttribute?.("role") || "").toLowerCase();
    if (/search/.test(role)) return true;
    const hay = [
      attrs["aria-label"],
      attrs.placeholder,
      attrs.name,
      attrs["data-testid"],
      el.getAttribute?.("id"),
      el.getAttribute?.("class"),
    ]
      .filter(Boolean)
      .join(" ");
    return /\b(search|filter|find)\b/i.test(hay);
  }

  function describeElement(el) {
    if (!el) return "";
    const tag = String(el.tagName || "node").toLowerCase();
    const attrs = attrsOf(el);
    let selector = tag;
    const id = el.getAttribute?.("id");
    if (id) selector += `#${scrubText(id, 60)}`;
    if (attrs.role) selector += `[role="${scrubText(attrs.role, 30)}"]`;
    if (attrs["aria-label"]) {
      selector += `[aria-label="${scrubText(attrs["aria-label"], 60)}"]`;
    }
    if (attrs.placeholder) {
      selector += `[placeholder="${scrubText(attrs.placeholder, 50)}"]`;
    }
    if (attrs.name) selector += `[name="${scrubText(attrs.name, 40)}"]`;
    if (attrs["data-testid"]) {
      selector += `[data-testid="${scrubText(attrs["data-testid"], 50)}"]`;
    }
    return selector.slice(0, 140);
  }

  function candidateInfo(el, extraReasons = []) {
    const attrs = attrsOf(el);
    const tag = String(el.tagName || "node").toLowerCase();
    const visible = isVisible(el);
    const rect = rectOf(el);
    const contenteditable =
      tag === "textarea" || tag === "input"
        ? undefined
        : el.getAttribute?.("contenteditable") || (el.isContentEditable ? "true" : undefined);
    const info = {
      selector: describeElement(el),
      tag,
      role: attrs.role || "",
      ariaLabel: scrubText(attrs["aria-label"] || "", 100),
      placeholder: scrubText(attrs.placeholder || "", 80),
      name: scrubText(attrs.name || "", 60),
      type: scrubText(attrs.type || "", 30),
      id: scrubText(el.getAttribute?.("id") || "", 80),
      classes: classTokens(el),
      contenteditable: contenteditable ? scrubText(contenteditable, 20) || true : undefined,
      visible,
      rect,
      reasons: [],
    };
    const reasons = [...extraReasons];
    if (!visible) reasons.push("hidden");
    if (rect.w < 80 || rect.h < 18) reasons.push("too_small");
    if (isRecipientLike(el, attrs)) reasons.push("recipient_field");
    if (isSearchLike(el, attrs)) reasons.push("search_like");
    if (el.disabled || el.readOnly) reasons.push("disabled");
    if (el.closest?.('[role="dialog"]')) reasons.push("in_dialog");
    if (el.closest?.('[id^="docking_InitVisiblePart_"]')) reasons.push("in_docking_compose");
    info.reasons = [...new Set(reasons)];
    for (const key of Object.keys(info)) {
      if (info[key] === "" || info[key] === undefined) delete info[key];
    }
    if (!info.classes?.length) delete info.classes;
    if (!info.reasons.length) delete info.reasons;
    return info;
  }

  function collectRawCandidates(max = 32) {
    let nodes = [];
    try {
      nodes = Array.from(
        document.querySelectorAll(
          'textarea, input:not([type="hidden"]), [contenteditable], iframe, [role="textbox"]'
        )
      );
    } catch {
      return [];
    }
    const seen = new Set();
    const list = [];
    for (const el of nodes) {
      if (seen.has(el) || isOwnNode(el)) continue;
      seen.add(el);
      if (el.closest?.('[role="listbox"], [role="option"]')) continue;
      const info = candidateInfo(el);
      const priority =
        (info.visible ? 40 : 0) +
        (info.tag === "div" || info.contenteditable ? 20 : 0) +
        (info.tag === "textarea" ? 18 : 0) +
        (info.role === "textbox" ? 12 : 0) +
        (info.reasons?.includes("in_dialog") ? 8 : 0) +
        (info.reasons?.includes("in_docking_compose") ? 8 : 0) -
        (info.reasons?.includes("recipient_field") ? 8 : 0);
      list.push({ el, info, priority });
    }
    list.sort((a, b) => b.priority - a.priority);
    return list.slice(0, max).map((item) => item.info);
  }

  function collectFrames() {
    const frames = [];
    for (const frame of Array.from(document.querySelectorAll("iframe")).slice(0, 8)) {
      if (isOwnNode(frame)) continue;
      let sameOrigin = false;
      let accessible = false;
      try {
        const src = frame.getAttribute("src") || "";
        if (src) {
          const resolved = new URL(src, location.href);
          sameOrigin = resolved.origin === location.origin;
        } else {
          sameOrigin = true;
        }
      } catch {
        sameOrigin = false;
      }
      try {
        accessible = Boolean(frame.contentDocument);
      } catch {
        accessible = false;
      }
      const item = {
        sameOrigin,
        accessible,
        visible: isVisible(frame),
        rect: rectOf(frame),
      };
      const src = sanitizeSrc(frame.getAttribute("src") || "");
      if (src) item.src = src;
      frames.push(item);
    }
    return frames;
  }

  function collectBlueprintNode(el, depth, budget, maxDepth) {
    if (!el || el.nodeType !== 1 || depth > maxDepth || budget.left <= 0) {
      budget.truncated = true;
      return null;
    }
    if (isOwnNode(el)) return null;
    const tag = String(el.tagName || "").toLowerCase();
    if (!tag || SKIP_TAGS.has(tag)) return null;
    budget.left -= 1;
    const attrs = attrsOf(el);
    const node = { tag };
    const id = el.getAttribute("id");
    if (id) node.id = scrubText(id, 80);
    const classes = classTokens(el);
    if (classes.length) node.classes = classes;
    if (attrs.role) node.role = scrubText(attrs.role, 30);
    const privateLabelZone = el.closest?.(
      '[role="listbox"], [role="option"], [role="article"], article'
    );
    const safeAria =
      !privateLabelZone &&
      (el.isContentEditable ||
        ["input", "textarea", "button", "select", "iframe"].includes(tag) ||
        ["textbox", "button", "combobox", "dialog", "main", "complementary", "search"].includes(
          String(attrs.role || "").toLowerCase()
        ));
    if (attrs["aria-label"] && safeAria) {
      node.ariaLabel = scrubText(attrs["aria-label"], 100);
    }
    if (attrs.placeholder && ["input", "textarea"].includes(tag)) {
      node.placeholder = scrubText(attrs.placeholder, 80);
    }
    const ce = el.getAttribute("contenteditable");
    if (ce) node.contenteditable = ce === "true" || ce === "" ? true : scrubText(ce, 20);
    if (attrs["data-testid"]) node.dataTestid = scrubText(attrs["data-testid"], 80);
    if (attrs.type) node.type = scrubText(attrs.type, 30);
    if (attrs.name) node.name = scrubText(attrs.name, 60);
    const visible = isVisible(el);
    node.visible = visible;
    if (el.hidden) node.hidden = true;
    if (el.disabled) node.disabled = true;
    const rect = rectOf(el);
    if (rect.w || rect.h) node.rect = rect;
    if (tag === "iframe") {
      const src = sanitizeSrc(el.getAttribute("src") || "");
      if (src) node.src = src;
      try {
        node.frameAccessible = Boolean(el.contentDocument);
      } catch {
        node.frameAccessible = false;
      }
      return node;
    }
    const children = [];
    for (const child of Array.from(el.children).slice(0, 16)) {
      if (budget.left <= 0) {
        budget.truncated = true;
        break;
      }
      const built = collectBlueprintNode(child, depth + 1, budget, maxDepth);
      if (built) children.push(built);
    }
    if (children.length) node.children = children;
    return node;
  }

  function relevantRoots(pageRoots) {
    if (Array.isArray(pageRoots)) {
      const roots = pageRoots.filter(
        (el) => el && el.isConnected && !isOwnNode(el)
      ).slice(0, 2);
      if (roots.length) return roots;
    }
    const selectors = [
      { sel: '[id^="docking_InitVisiblePart_"]', score: 100 },
      { sel: '[role="dialog"]', score: 90 },
      { sel: '[class*="compose" i], [data-testid*="compose" i]', score: 70 },
      { sel: "form", score: 55 },
      { sel: '[role="main"], main', score: 40 },
    ];
    const picked = [];
    const seen = new Set();
    for (const { sel, score } of selectors) {
      let list = [];
      try {
        list = Array.from(document.querySelectorAll(sel));
      } catch {
        continue;
      }
      for (const el of list) {
        if (seen.has(el) || isOwnNode(el) || !isVisible(el)) continue;
        seen.add(el);
        if (picked.some((p) => p.el.contains(el) || el.contains(p.el))) continue;
        const rect = rectOf(el);
        picked.push({ el, score, area: rect.w * rect.h });
      }
      if (picked.length >= 2) break;
    }
    picked.sort((a, b) => b.score - a.score);
    if (picked.length) return picked.slice(0, 2).map((p) => p.el);
    return document.body ? [document.body] : [];
  }

  function collectDomSnapshot(pageRoots, { maxNodes = 160, maxDepth = 7 } = {}) {
    const roots = relevantRoots(pageRoots);
    const budget = { left: maxNodes, truncated: false };
    const children = [];
    const depth = roots.length === 1 && roots[0] === document.body ? 0 : 0;
    for (const root of roots) {
      if (budget.left <= 0) {
        budget.truncated = true;
        break;
      }
      const built = collectBlueprintNode(
        root,
        roots.length > 1 ? 1 : 0,
        budget,
        maxDepth
      );
      if (built) children.push(built);
    }
    void depth;
    if (!children.length) return null;
    const root =
      children.length === 1
        ? children[0]
        : { tag: "document", visible: true, children };
    return { root, truncated: budget.truncated };
  }

  function createSession({ adapter = "none", profile = "" } = {}) {
    let adapterName = adapter;
    let profileName = profile;
    let detection = {};
    const session = {};
    const trace = [];
    const MAX_TRACE = 80;

    return {
      get adapter() {
        return adapterName;
      },
      get profile() {
        return profileName;
      },
      setAdapter(nextAdapter, nextProfile = "") {
        adapterName = nextAdapter || adapterName;
        profileName = nextProfile || profileName;
      },
      event(name, data = {}) {
        const entry = {
          t: Math.round(performance.now()),
          event: scrubText(name, 60).replace(/[^a-zA-Z0-9_.:-]/g, "_") || "event",
        };
        if (data && typeof data === "object") {
          let count = 0;
          for (const [key, value] of Object.entries(data)) {
            if (count >= 6) break;
            if (
              /^(text|body|draft|subject|prompt|content|value|apiKey|key|token|password|snippet|html)$/i.test(
                key
              )
            ) {
              continue;
            }
            const cleanKey = key.replace(/[^A-Za-z0-9_]/g, "").slice(0, 30);
            if (!cleanKey) continue;
            if (typeof value === "boolean") entry[cleanKey] = value;
            else if (typeof value === "number" && Number.isFinite(value)) {
              entry[cleanKey] = Math.round(value * 100) / 100;
            } else if (typeof value === "string") {
              entry[cleanKey] = scrubText(value, 80);
            } else if (Array.isArray(value)) {
              entry[cleanKey] = `count:${value.length}`;
            } else continue;
            count += 1;
          }
        }
        trace.push(entry);
        if (trace.length > MAX_TRACE) trace.shift();
      },
      setDetection(next) {
        detection = next && typeof next === "object" ? next : {};
      },
      mergeDetection(patch) {
        if (patch && typeof patch === "object") {
          detection = { ...detection, ...patch };
        }
      },
      setSession(patch) {
        if (patch && typeof patch === "object") {
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined) continue;
            if (
              /^(text|body|draft|subject|prompt|content|value|apiKey|key|token|password|snippet|html)$/i.test(
                key
              )
            ) {
              continue;
            }
            session[key] =
              typeof value === "string" ? scrubText(value, 300) : value;
          }
        }
      },
      snapshot() {
        return {
          adapter: adapterName,
          profile: profileName,
          detection: { ...detection },
          session: { ...session },
          trace: trace.map((entry) => ({ ...entry })),
        };
      },
    };
  }

  function buildReport({
    source = "panel",
    symptom = "unknown",
    adapter = "",
    profile = "",
    sessionSnapshot = null,
    pageRoots = undefined,
    notes = [],
    maxDomNodes = 160,
  } = {}) {
    const snap = sessionSnapshot || {};
    const detection = { ...(snap.detection || {}) };
    if (!Array.isArray(detection.candidates) || !detection.candidates.length) {
      detection.candidates = collectRawCandidates();
    }
    if (Array.isArray(notes) && notes.length) {
      detection.notes = [...(detection.notes || []), ...notes].slice(0, 8);
    }
    const dom = collectDomSnapshot(pageRoots, { maxNodes: maxDomNodes });
    const report = {
      schema: 1,
      source,
      symptom,
      adapter: adapter || snap.adapter || "none",
      profile: profile || snap.profile || "",
      extension: {
        browser: parseBrowser(navigator.userAgent),
        permissions: [],
      },
      site: {
        host: location.hostname || "unknown-site",
        lang: document.documentElement?.lang || "",
        routeFlags: {
          taskMail: /(?:[?&])_task=mail\b/i.test(location.search),
          composeDeeplink: /deeplink\/compose/i.test(
            `${location.pathname}${location.hash}`
          ),
        },
        frames: collectFrames(),
        viewport: {
          w: Math.round(window.innerWidth || 0),
          h: Math.round(window.innerHeight || 0),
        },
      },
      detection,
      session: { ...(snap.session || {}) },
      trace: Array.isArray(snap.trace) ? snap.trace.slice(-80) : [],
    };
    if (dom) report.dom = dom;
    if (!report.site.lang) delete report.site.lang;
    return report;
  }

  function rootsFor(editor) {
    if (!editor?.isConnected) return undefined;
    const selectors = [
      '[id^="docking_InitVisiblePart_"]',
      '[role="dialog"]',
      '[class*="compose" i]',
      '[data-testid*="compose" i]',
      "form",
    ];
    for (const sel of selectors) {
      try {
        const root = editor.closest(sel);
        if (root && !isOwnNode(root)) return [root];
      } catch {
        /* ignore */
      }
    }
    let node = editor;
    for (let i = 0; i < 3 && node?.parentElement; i += 1) node = node.parentElement;
    return node ? [node] : undefined;
  }

  function sendReportToBackground(report) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "openIssue", report }, (res) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(res || { ok: false, error: "No response from the extension." });
        });
      } catch (err) {
        resolve({ ok: false, error: err?.message || "Could not open report." });
      }
    });
  }

  globalThis.__cc3PageDiag = {
    scrubText,
    parseBrowser,
    describeElement,
    candidateInfo,
    createSession,
    collectRawCandidates,
    collectDomSnapshot,
    collectFrames,
    buildReport,
    rootsFor,
    sendReportToBackground,
  };
})();
