(() => {
  "use strict";

  // Injected only on an explicit toolbar popup click (activeTab). Idempotent.
  if (window.__cc3Generic?.reopen) {
    window.__cc3Generic.reopen();
    return;
  }

  const hostName = (globalThis.__cc3FixtureHost || location.hostname).toLowerCase();
  const isOutlookWeb = /^(?:outlook\.cloud\.microsoft|outlook\.com|outlook\.live\.com|outlook\.office\.com|outlook\.office365\.com|outlook\.office365\.us)$/i.test(
    hostName
  );
  const adapterName = isOutlookWeb ? "outlook" : "generic";
  const isBuiltInHost =
    hostName === "mail.google.com" ||
    hostName === "ac.in" ||
    hostName.endsWith(".ac.in");
  if (
    isBuiltInHost ||
    window.__cc2rcShell ||
    document.querySelector("[data-cc2-host], [data-cc2rc-host]")
  ) {
    return;
  }

  document.querySelectorAll("[data-cc3-host]").forEach((n) => n.remove());

  const CFG = {
    maxContextTokens: 8000,
    maxQuoteChars: 32000,
    debug: /(?:[?&#])cc3-debug(?:[=&]|$)/.test(location.href),
  };

  const CHROME_RELOAD = "The extension was reloaded. Refresh this webmail tab.";
  const REFINE_LABEL = {
    shorter: "Shorter",
    detailed: "Detailed",
    formal: "Formal",
    warmer: "Warmer",
  };

  const PROFILES = [
    {
      name: "outlook",
      test: /^(?:outlook\.cloud\.microsoft|outlook\.com|outlook\.live\.com|outlook\.office\.com|outlook\.office365\.com|outlook\.office365\.us)$/i,
      compose: [
        '[contenteditable="true"][role="textbox"][aria-label*="Message body" i]',
        '[contenteditable="true"][aria-label*="Message body" i]',
        '[role="textbox"][aria-label*="Message body" i]',
        '[id^="docking_InitVisiblePart_"] [contenteditable="true"][role="textbox"]',
        '[id^="docking_InitVisiblePart_"] [contenteditable="true"]',
      ],
      subject: [
        'input[aria-label*="Subject" i]',
        'input[placeholder*="Add a subject" i]',
        'input[placeholder*="Subject" i]',
        'input[data-testid*="subject" i]',
      ],
      messages: ['[role="document"]'],
    },
    {
      name: "proton",
      test: /(^|\.)proton\.(me|mail\.com)$/i,
      compose: [
        '.composer [contenteditable="true"]',
        '.ProseMirror[contenteditable="true"]',
        'div[contenteditable="true"][data-testid*="composer" i]',
      ],
      subject: [
        'input[data-testid="subject" i]',
        'input[placeholder*="Subject" i]',
        'input[name="subject"]',
      ],
      messages: ['[data-testid*="message" i]', '.message-container'],
    },
    {
      name: "fastmail",
      test: /(^|\.)fastmail\.(com|fm)$/i,
      compose: [
        '.v-Editor [contenteditable="true"]',
        '[contenteditable="true"][aria-label*="Message body" i]',
      ],
      subject: ['input[name="subject"]', 'input[placeholder*="Subject" i]'],
      messages: ['.v-MessageCard', '[data-testid*="message" i]'],
    },
    {
      name: "zoho",
      test: /(^|\.)zoho\.(com|in|eu|com\.au|jp|ca)$/i,
      compose: [
        '#Editor [contenteditable="true"]',
        '.zmail-editor [contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
      ],
      subject: [
        'input[placeholder*="Subject" i]',
        'input[id*="subject" i]',
        'input[name*="subject" i]',
      ],
      messages: ['[class*="message" i]'],
    },
    {
      name: "yahoo",
      test: /(^|\.)mail\.yahoo\.com$/i,
      compose: [
        'div[contenteditable="true"][role="textbox"][aria-label*="Message" i]',
        'div[contenteditable="true"][data-testid*="editor" i]',
        '#editor [contenteditable="true"]',
      ],
      subject: [
        'input[placeholder*="Subject" i]',
        'input[data-testid*="subject" i]',
        'input[name="subject"]',
      ],
      messages: ['[data-testid*="message" i]', '[role="article"]'],
    },
  ];

  const profile = PROFILES.find((p) => p.test.test(hostName)) || null;
  const pageDiag = globalThis.__cc3PageDiag || null;
  const noopDiag = {
    adapter: adapterName,
    profile: profile?.name || "",
    event() {},
    setDetection() {},
    mergeDetection() {},
    setSession() {},
    snapshot() {
      return {
        adapter: adapterName,
        profile: profile?.name || "",
        detection: {},
        session: {},
        trace: [],
      };
    },
  };
  const diag =
    pageDiag?.createSession?.({ adapter: adapterName, profile: profile?.name || "" }) ||
    noopDiag;
  window.__cc3Diag = diag;

  const EDITABLE_SELECTOR = [
    '[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"][aria-label*="Message" i]',
    '[contenteditable="true"][aria-label*="Body" i]',
    ".ProseMirror[contenteditable=\"true\"]",
    '[data-lexical-editor="true"]',
    ".cke_editable",
    '.tox-tinymce [contenteditable="true"]',
    '[contenteditable="true"]',
    'textarea[aria-label*="Message" i]',
    'textarea[name*="body" i]',
    'textarea[placeholder*="Message" i]',
    "textarea",
  ].join(",");

  const SUBJECT_SELECTOR = [
    'input[name*="subject" i]',
    'input[aria-label*="Subject" i]',
    'input[placeholder*="Subject" i]',
    'input[id*="subject" i]',
    'input[class*="subject" i]',
  ].join(",");

  const SIGNATURE_IN_EDITOR =
    '[class*="signature" i], [data-signature], #signature, [id*="signature" i], [aria-label*="signature" i]';
  const QUOTE_IN_EDITOR =
    'blockquote, [class*="gmail_quote" i], [class*="quote" i]';
  const OUTLOOK_QUOTE_SELECTOR =
    '#appendonsend, [id$="appendonsend" i], [id*="divRplyFwdMsg" i], blockquote, [class*="gmail_quote" i], [class*="quote" i]';
  const OUTLOOK_QUOTE_BOUNDARY_SELECTOR =
    '#appendonsend, [id$="appendonsend" i], [id*="divRplyFwdMsg" i]';
  const GENERIC_SUBJECT =
    'input[name*="subject" i], input[aria-label*="Subject" i], input[placeholder*="Subject" i], input[class*="subject" i], input[id*="subject" i]';
  const NOTICE_TEXT =
    "Compose box not found. Open a reply or new message, then click Compose Copilot again.";

  const SPARKLE_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <path d="M11 2.6l1.9 5.4 5.4 1.9-5.4 1.9L11 17.2 9.1 11.8 3.7 9.9l5.4-1.9z" fill="currentColor"/>
    <path d="M18.6 2.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="#F6C945"/>
    <circle cx="18.1" cy="13.8" r="0.7" fill="currentColor"/>
  </svg>`;

  const BUTTON_CSS = `
    .fab{width:28px;height:28px;border-radius:50%;border:1px solid #0B6B66;background:#0B6B66;color:#fff;
      cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;
      box-shadow:0 2px 9px rgba(0,0,0,.24)}
    .fab:hover{background:#0E7C75;border-color:#0E7C75}
    .fab:focus-visible{outline:2px solid #4CC2B9;outline-offset:2px}
    .fab svg{display:block}
    @media (prefers-color-scheme:dark){
      .fab{border-color:#4CC2B9;box-shadow:0 2px 12px rgba(0,0,0,.55)}
    }`;

  const PANEL_CSS = `
    :host{all:initial}
    .p{--bg:#fff;--fg:#1c2226;--mut:#5b666e;--line:#d5dbe0;--chip:#edf0f2;--chiph:#e1e6ea;
      --acc:#0a6b66;--accfg:#fff;--warn:#b3261e;
      position:fixed;box-sizing:border-box;width:min(440px,calc(100vw - 16px));padding:10px;
      font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);background:var(--bg);
      border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.2);max-height:min(72vh,640px);overflow:auto}
    @media (prefers-color-scheme:dark){
      .p{--bg:#1e2327;--fg:#e6eaed;--mut:#98a3ab;--line:#374048;--chip:#2a3137;--chiph:#343c43;
        --acc:#4cc2b9;--accfg:#06211f;--warn:#ff8a80;
        box-shadow:0 8px 30px rgba(0,0,0,.55)}
    }
    [hidden]{display:none!important}
    button{font:inherit;color:inherit;cursor:pointer}
    .head{display:flex;align-items:center;gap:6px;margin:0 0 8px}
    .title{font-weight:600;font-size:13px;white-space:nowrap}
    .report-link{margin-left:auto;padding:1px 2px;border:0;background:transparent;color:var(--mut);
      font-size:11px;text-decoration:underline;white-space:nowrap}
    .report-link:hover{color:var(--fg)}
    .report-link:disabled{opacity:.5;cursor:default}
    .badge{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      font-size:11px;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:999px;padding:1px 7px}
    .badge:hover{background:var(--chip);color:var(--fg)}
    .intent{box-sizing:border-box;width:100%;min-height:34px;max-height:96px;resize:none;overflow:hidden;padding:6px 8px;
      font:inherit;color:var(--fg);background:transparent;border:1px solid var(--line);border-radius:7px}
    .intent:focus{outline:2px solid var(--acc);outline-offset:1px}
    .result{margin-top:8px}
    .out{max-height:220px;overflow:auto;white-space:pre-wrap;padding:8px;border-radius:7px;background:var(--chip);
      font-size:13px;line-height:1.5}
    .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px}
    .chip{padding:3px 9px;border:0;border-radius:6px;background:var(--chip);font-size:12px}
    .chip:hover{background:var(--chiph)}
    .chip:disabled{opacity:.45;cursor:default}
    .chip.attention{background:var(--acc);color:var(--accfg)}
    .variants{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
    .variant-tab{padding:2px 8px;border:1px solid var(--line);border-radius:6px;background:transparent;font-size:11.5px;color:var(--mut)}
    .variant-tab.active{border-color:var(--acc);color:var(--fg);font-weight:600}
    .variant-tab:disabled{opacity:.45;cursor:default}
    .subject-row{display:flex;align-items:center;gap:6px;margin-top:6px;padding:5px 7px;border:1px solid var(--line);border-radius:6px;font-size:12px}
    .subject-label{color:var(--mut);flex:none}
    .subject-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .grow{flex:1}
    .warn{margin-top:6px;color:var(--warn);font-size:12px}
    .bar{display:flex;align-items:center;gap:6px;margin-top:8px}
    .status{flex:1;min-height:18px;color:var(--mut);font-size:12px}
    .status.err{color:var(--warn)}
    .btn{padding:4px 10px;border:1px solid var(--line);border-radius:6px;background:transparent}
    .btn:hover{background:var(--chip)}
    .btn.primary{background:var(--acc);border-color:var(--acc);color:var(--accfg)}
    .btn.primary:hover{filter:brightness(.95)}
    .btn.ghost{border-color:transparent;color:var(--mut)}
    .btn:disabled{opacity:.5;cursor:default}
    :is(button,textarea):focus-visible{outline:2px solid var(--acc);outline-offset:1px}`;

  const NOTICE_CSS = `
    :host{all:initial}
    [hidden]{display:none!important}
    .n{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(360px,calc(100vw - 32px));padding:10px 12px;
      border-radius:9px;background:#1c2226;color:#fff;font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
      box-shadow:0 8px 26px rgba(0,0,0,.28)}
    @media (prefers-color-scheme:dark){.n{background:#e6eaed;color:#1c2226}}
    .msg{font-size:13px}
    .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
    .nb{padding:4px 10px;border:1px solid rgba(127,127,127,.5);border-radius:6px;background:transparent;color:inherit;
      font:inherit;font-size:12px;cursor:pointer}
    .nb:hover{background:rgba(127,127,127,.16)}
    .nb.primary{background:#0a6b66;border-color:#0a6b66;color:#fff;font-weight:600}
    .nb.primary:hover{background:#0e7c75}
    .nb:disabled{opacity:.55;cursor:default}
    .nstatus{min-height:16px;margin-top:6px;font-size:11.5px;opacity:.85}`;

  const buttons = new Map();
  const lastIntent = new WeakMap();
  let lastCount = -1;
  let lastCandidateReport = [];
  let lastCompose = null;
  let noticeHost = null;
  let noticeTimer = null;

  const debug = (...args) => {
    if (CFG.debug) console.debug("[cc3 generic]", ...args);
  };

  let panelHost = null;
  let panelRoot = null;
  let panel = null;
  let intentEl = null;
  let statusEl = null;
  let previewEl = null;
  let resultEl = null;
  let chipsEl = null;
  let warnEl = null;
  let generateBtn = null;
  let stopBtn = null;
  let insertBtn = null;
  let retryBtn = null;
  let badgeEl = null;
  let setupBtn = null;
  let variantsEl = null;
  let subjectRowEl = null;
  let subjectTextEl = null;
  let configured = false;
  let localProfile = false;
  let supportsVariants = true;

  const ui = {
    open: false,
    target: null,
    subjectEl: null,
    context: null,
    sessionId: "",
    state: "idle",
    raw: "",
    draft: "",
    warnings: [],
    stats: null,
    draftPort: null,
    warmupPort: null,
    refinePort: null,
    inserted: null,
    original: "",
    dirty: false,
    startDraft: "",
    waitTimer: null,
    previewRaf: 0,
    inserting: false,
    suppressInputUntil: 0,
    variants: [],
    activeVariant: 0,
    variantBusy: false,
    variantPort: null,
    variantFinish: null,
    lastIntent: "",
    owner: { name: "", email: "" },
    subjectSuggestion: "",
    subjectLoading: false,
    retryAction: null,
    previousFocus: null,
    reportSymptom: "manual_report",
  };

  // ---------- DOM helpers ----------

  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

  function applyStyles(root, css) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } catch {
      const style = document.createElement("style");
      style.textContent = css;
      root.appendChild(style);
    }
  }

  function normalizeText(s) {
    return String(s || "")
      .replace(/\u00a0/g, " ")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function newSessionId() {
    try {
      if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    } catch {
      /* fall through */
    }
    return `cc3-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      if (Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2;
    } catch {
      return false;
    }
  }

  function isEditable(el) {
    if (!el) return false;
    if (el instanceof HTMLTextAreaElement) return !el.disabled && !el.readOnly;
    if (el instanceof HTMLInputElement) return false;
    return Boolean(el.isContentEditable || el.getAttribute("contenteditable") === "true");
  }

  function isSearchLike(el) {
    if (!el) return false;
    if (el instanceof HTMLInputElement && el.type === "search") return true;
    const role = String(el.getAttribute("role") || "");
    if (/search/i.test(role)) return true;
    const hay = [
      el.getAttribute("aria-label"),
      el.getAttribute("placeholder"),
      el.getAttribute("name"),
      el.getAttribute("id"),
      el.getAttribute("class"),
      el.getAttribute("data-testid"),
    ]
      .filter(Boolean)
      .join(" ");
    return /\b(search|filter|find)\b/i.test(hay);
  }

  function isOwnElement(el) {
    return Boolean(
      el?.closest?.("[data-cc3-host], [data-cc2-host], [data-cc2rc-host]")
    );
  }

  function isRecipientField(el) {
    if (!el) return false;
    const aria = String(el.getAttribute?.("aria-label") || "").trim();
    if (/^(?:to|cc|bcc)(?:\b|[,:])/i.test(aria)) return true;
    if (/^(?:para|an|à|destinataire|destinatario)(?:\b|[,:])/i.test(aria)) {
      return true;
    }
    if (/\brecipient\b/i.test(aria)) return true;
    const role = String(el.getAttribute?.("role") || "").toLowerCase();
    if (role === "combobox" || el.closest?.('[role="combobox"]')) return true;
    if (
      el.getAttribute?.("aria-autocomplete") ||
      /listbox/i.test(el.getAttribute?.("aria-haspopup") || "")
    ) {
      return true;
    }
    const hay = [
      el.getAttribute?.("id"),
      el.getAttribute?.("class"),
      el.getAttribute?.("name"),
      el.getAttribute?.("data-testid"),
      el.getAttribute?.("placeholder"),
    ]
      .filter(Boolean)
      .join(" ");
    return /(?:picker|recipient|tokenfield|to[-_]?field|addressfield|ms-BasePicker)/i.test(
      hay
    );
  }

  function isForwardSubject(subject) {
    return /^\s*fwd?\s*:/i.test(subject || "");
  }

  function getProfile() {
    return profile;
  }

  // ---------- Subject detection ----------

  function subjectCandidatesIn(root) {
    if (!root?.querySelectorAll) return [];
    const selector = profile?.subject?.length
      ? `${profile.subject.join(",")}, ${SUBJECT_SELECTOR}`
      : SUBJECT_SELECTOR;
    let list;
    try {
      list = Array.from(root.querySelectorAll(selector));
    } catch {
      list = Array.from(root.querySelectorAll(GENERIC_SUBJECT));
    }
    return list.filter(
      (el) =>
        el instanceof HTMLInputElement &&
        !el.disabled &&
        !el.readOnly &&
        el.type !== "hidden" &&
        isVisible(el)
    );
  }

  function findOutlookSubjectFallback(editor) {
    if (!editor) return null;
    let node = editor;
    for (let i = 0; i < 9 && node; i += 1) {
      if (node.querySelectorAll) {
        let inputs = [];
        try {
          inputs = Array.from(node.querySelectorAll("input"));
        } catch {
          inputs = [];
        }
        for (const el of inputs) {
          if (!(el instanceof HTMLInputElement)) continue;
          if (el.disabled || el.readOnly || el.type === "hidden") continue;
          if (
            ["checkbox", "radio", "search", "file", "submit", "button"].includes(
              el.type
            )
          ) {
            continue;
          }
          if (!isVisible(el)) continue;
          if (isRecipientField(el) || isSearchLike(el)) continue;
          if (el.closest?.('[role="listbox"], [role="option"]')) continue;
          return el;
        }
      }
      if (node === document.body || node === document.documentElement) break;
      node = node.parentElement;
    }
    return null;
  }

  function findSubjectFor(editor) {
    if (!editor) return null;
    let node = editor;
    for (let i = 0; i < 9 && node; i += 1) {
      const found = subjectCandidatesIn(node);
      if (found.length) return found[0];
      if (node === document.body || node === document.documentElement) break;
      node = node.parentElement;
    }
    if (isOutlookWeb) return findOutlookSubjectFallback(editor);
    return null;
  }

  function readSubject(editor) {
    const input = findSubjectFor(editor);
    return String(input?.value || "").trim();
  }

  // ---------- Draft and editor text ----------

  function draftTextLimit(value) {
    const text = String(value || "");
    let limit = text.length;
    const patterns = [
      /(?:^|\n)-- ?\n/,
      /(?:^|\n)On [^\n]{5,300} wrote:/i,
      /(?:^|\n)From:\s/,
    ];
    for (const re of patterns) {
      const m = re.exec(text);
      if (m) limit = Math.min(limit, m.index);
    }
    return limit;
  }

  function earlierNode(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? a : b;
  }

  function outlookQuoteBoundary(editor) {
    if (!editor?.querySelector) return null;
    return (
      editor.querySelector(OUTLOOK_QUOTE_SELECTOR) ||
      editor.querySelector(QUOTE_IN_EDITOR)
    );
  }

  function outlookQuoteMarker(editor) {
    if (!editor) return "none";
    if (editor instanceof HTMLTextAreaElement) {
      const value = String(editor.value || "");
      if (/(?:^|\n)(?:On [^\n]{5,300} wrote:|From:\s)/i.test(value)) {
        return "text_quote";
      }
      return "none";
    }
    if (editor.querySelector('#appendonsend, [id$="appendonsend" i]')) {
      return "appendonsend";
    }
    if (editor.querySelector('[id*="divRplyFwdMsg" i]')) {
      return "divRplyFwdMsg";
    }
    if (editor.querySelector(QUOTE_IN_EDITOR)) return "quote";
    return "none";
  }

  function outlookStopNode(editor) {
    if (!editor?.querySelector) return null;
    const quote = outlookQuoteBoundary(editor);
    const signature = editor.querySelector(SIGNATURE_IN_EDITOR);
    return earlierNode(quote, signature);
  }

  function readDraftSoFar(editor) {
    if (!editor) return "";
    if (editor instanceof HTMLTextAreaElement) {
      const value = String(editor.value || "");
      return normalizeText(value.slice(0, draftTextLimit(value)));
    }
    if (isOutlookWeb) {
      const stop = outlookStopNode(editor);
      let text = "";
      try {
        const range = document.createRange();
        range.selectNodeContents(editor);
        if (stop && editor.contains(stop)) range.setEndBefore(stop);
        text = normalizeText(range.toString());
      } catch {
        text = "";
      }
      const placeholder = editor.getAttribute("data-placeholder");
      if (placeholder && text === normalizeText(placeholder)) return "";
      return text;
    }
    const clone = editor.cloneNode(true);
    clone
      .querySelectorAll(
        `${QUOTE_IN_EDITOR}, ${SIGNATURE_IN_EDITOR}, [data-cc3-host], script, style`
      )
      .forEach((n) => n.remove());
    const text = normalizeText(clone.innerText || clone.textContent || "");
    const placeholder = editor.getAttribute("data-placeholder");
    if (placeholder && text === normalizeText(placeholder)) return "";
    return text;
  }

  function editorStopNode(editor) {
    if (isOutlookWeb) return outlookStopNode(editor);
    const quote = editor.querySelector(QUOTE_IN_EDITOR);
    const signature = editor.querySelector(SIGNATURE_IN_EDITOR);
    return earlierNode(quote, signature);
  }

  // ---------- Thread extraction ----------

  function cleanIdentityText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function normalizePersonName(value) {
    return cleanIdentityText(value)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function extractEmail(value) {
    const m = String(value || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return m ? m[0].toLowerCase() : "";
  }

  function parseIdentityText(value) {
    const raw = cleanIdentityText(value);
    const google = raw.match(/Google Account:\s*(.*?)\s*\(([^)]+)\)/i);
    if (google) {
      return {
        name: cleanIdentityText(google[1]),
        email: cleanIdentityText(google[2]).toLowerCase(),
      };
    }
    const email = extractEmail(raw);
    if (!email) return { name: "", email: "" };
    const name = cleanIdentityText(
      raw
        .replace(/<[^>]*>/g, " ")
        .replace(email, " ")
        .replace(/[()]/g, " ")
        .replace(/\b(?:account|manager|profile|google|microsoft|for|signed|in|as)\b/gi, " ")
    );
    return { name, email };
  }

  function signatureOwnerName(text) {
    const lines = normalizeText(text)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (line.length > 80) continue;
      if (/@/.test(line) || /^https?:/i.test(line)) continue;
      if (/^--/.test(line)) continue;
      if (
        /^(?:best|regards|thanks|thank you|cheers|sincerely|warm regards|kind regards|best regards)[,!.]*$/i.test(
          line
        )
      ) {
        continue;
      }
      if (/^\+?\d[\d\s().-]{6,}$/.test(line)) continue;
      return line;
    }
    return "";
  }

  function detectOwner(editor) {
    let owner = { name: "", email: "" };
    const selectors = [
      '[aria-label*="Account manager" i]',
      '[aria-label*="Google Account" i]',
      '[aria-label*="Microsoft account" i]',
      "header [data-email]",
      '[role="banner"] [data-email]',
    ];
    for (const sel of selectors) {
      let nodes = [];
      try {
        nodes = Array.from(document.querySelectorAll(sel));
      } catch {
        continue;
      }
      for (const node of nodes) {
        const text =
          node.getAttribute("aria-label") ||
          node.getAttribute("data-email") ||
          node.textContent ||
          "";
        const parsed = parseIdentityText(text);
        owner = {
          name: owner.name || parsed.name,
          email: owner.email || parsed.email,
        };
        if (owner.email && owner.name) break;
      }
      if (owner.email && owner.name) break;
    }
    if (!owner.name && editor) {
      if (editor instanceof HTMLTextAreaElement) {
        const m = String(editor.value || "").match(
          /(?:^|\n)-- ?\n([\s\S]{1,160}?)(?:\n\n|$)/
        );
        if (m) owner.name = signatureOwnerName(m[1]);
      } else {
        let sig = null;
        try {
          sig = editor.querySelector(SIGNATURE_IN_EDITOR);
        } catch {
          sig = null;
        }
        if (!sig) {
          const root = editor.closest?.(
            '[role="dialog"], form, [class*="compose" i], [data-testid*="compose" i]'
          );
          try {
            sig = root?.querySelector?.(SIGNATURE_IN_EDITOR) || null;
          } catch {
            sig = null;
          }
        }
        const sigText = normalizeText(sig?.innerText || sig?.textContent || "");
        owner.name = signatureOwnerName(sigText);
        const email = extractEmail(sigText);
        if (!owner.email && email) owner.email = email;
      }
    }
    return owner;
  }

  function isSelfSender(from, email, owner) {
    const raw = cleanIdentityText(from);
    if (!raw) return false;
    if (/(?:^|[\s(<])(?:you|me|myself)(?:$|[\s)>])/i.test(raw)) return true;
    const ownerEmail = cleanIdentityText(owner?.email).toLowerCase();
    const fromEmail = cleanIdentityText(email).toLowerCase() || extractEmail(raw);
    if (ownerEmail && fromEmail && ownerEmail === fromEmail) return true;
    const ownerName = normalizePersonName(owner?.name);
    if (!ownerName) return false;
    const sender = normalizePersonName(
      raw.replace(/<[^>]*>/g, " ").replace(/^from:\s*/i, "")
    );
    if (!sender) return false;
    if (sender === ownerName) return true;
    const a = sender.split(/\s+/).filter(Boolean);
    const b = ownerName.split(/\s+/).filter(Boolean);
    if (!a.length || !b.length) return false;
    if (a.length === 1 && b.length > 1 && a[0].length >= 3) return b[0] === a[0];
    if (b.length === 1 && a.length > 1 && b[0].length >= 3) return a[0] === b[0];
    return false;
  }

  function cleanHeaderSender(value) {
    let text = cleanIdentityText(value)
      .replace(/^.*?\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AP]M)?\s*,?\s*/i, "")
      .replace(/<[^>]*>/g, " ")
      .replace(/^.*?\b\d{4}\b\s*,?\s*/, "");
    return cleanIdentityText(text.replace(/,/g, " "));
  }

  function parseQuoteSender(header) {
    const raw = String(header || "");
    const fromLine = raw.match(/\bFrom:\s*([^\n]+)/i);
    if (fromLine) {
      const value = cleanIdentityText(fromLine[1]);
      const email = extractEmail(value);
      const name = cleanIdentityText(
        value.replace(/<[^>]*>/g, " ").replace(email, " ").replace(/[(),]/g, " ")
      );
      return { from: name || email || "Message", email };
    }
    const angle = raw.match(
      /On [^\n]*? ([^<>\n]+?)\s*<([^>\s]+@[^>\s]+)>\s*wrote:/i
    );
    if (angle) {
      return {
        from: cleanHeaderSender(angle[1]) || cleanIdentityText(angle[1]) || "Message",
        email: angle[2].toLowerCase(),
      };
    }
    const plain = raw.match(/On ([^\n]+?)\s+wrote:/i);
    if (plain) {
      const before = cleanIdentityText(plain[1]);
      const email = extractEmail(before);
      const from = cleanHeaderSender(before) || email || "Earlier message";
      return { from, email };
    }
    return { from: "Message", email: "" };
  }

  function makeQuoteMessage(text, owner) {
    const parsed = parseQuoteSender(text);
    const latestSelf = isSelfSender(parsed.from, parsed.email, owner);
    return {
      from: "Quoted thread (newest first)",
      date: "",
      text,
      ...(latestSelf ? { latestSelf: true } : {}),
    };
  }

  function extractMessageText(node, editor) {
    const clone = node.cloneNode(true);
    clone
      .querySelectorAll(
        [
          "[data-cc3-host]",
          "[data-cc2-host]",
          "[data-cc2rc-host]",
          "script",
          "style",
          "nav",
          "button",
          '[role="button"]',
          '[role="toolbar"]',
          "input",
          "textarea",
          "select",
          SIGNATURE_IN_EDITOR,
          '[class*="attach" i]',
          '[data-testid*="attachment" i]',
        ].join(",")
      )
      .forEach((n) => n.remove());
    // Remove the compose editor from the cloned message text if it is nested.
    const editable = clone.querySelector('[contenteditable="true"], [role="textbox"]');
    if (editable && node.contains(editor)) editable.remove();
    const visible = normalizeText(clone.innerText || "");
    const all = normalizeText(clone.textContent || "");
    const text = visible.length >= 10 ? visible : all || visible;
    return text.slice(0, 6000);
  }

  function messageHeader(node) {
    const fromEl = node.querySelector(
      '[class*="sender" i], [class*="from" i], [aria-label*="from" i], [data-testid*="sender" i]'
    );
    const timeEl = node.querySelector("time, [datetime]");
    let from = fromEl
      ? normalizeText(fromEl.innerText || fromEl.textContent || "")
      : "";
    from = from.replace(/^from:\s*/i, "").split("\n")[0].trim().slice(0, 120);
    let date = "";
    let ts = null;
    if (timeEl) {
      date = normalizeText(
        timeEl.getAttribute("datetime") ||
          timeEl.innerText ||
          timeEl.textContent ||
          ""
      )
        .split("\n")[0]
        .trim()
        .slice(0, 80);
      const stamp = timeEl.getAttribute("datetime");
      if (stamp) {
        const parsed = Date.parse(stamp);
        if (Number.isFinite(parsed)) ts = parsed;
      }
    }
    return {
      from: from || "Message",
      date,
      email: extractEmail(from),
      ts,
    };
  }

  function messageNodes(editor, owner = detectOwner(editor)) {
    const selectors = [
      '[role="article"]',
      "article",
      "[data-message-id]",
      '[data-testid*="message" i]',
      '[class*="message" i]',
      '[class*="email" i]',
    ];
    if (profile?.messages?.length) selectors.unshift(...profile.messages);
    let nodes = [];
    for (const sel of selectors) {
      try {
        nodes.push(...document.querySelectorAll(sel));
      } catch {
        /* invalid site selector */
      }
    }
    nodes = [...new Set(nodes)];

    const composeRegion =
      editor.closest(
        '[role="dialog"], [class*="compose" i], [data-testid*="compose" i]'
      ) || null;

    const scored = [];
    for (const node of nodes) {
      if (isOwnElement(node) || !isVisible(node)) continue;
      if (node === editor || node.contains(editor) || editor.contains(node)) continue;
      if (composeRegion && composeRegion.contains(node)) continue;
      const cls = `${node.className || ""} ${node.id || ""}`;
      if (
        /(?:list|container|group|thread|conversation|inbox|toolbar|wrapper|panel|sidebar|items|row)/i.test(
          cls
        ) &&
        !/article|data-message-id/.test(
          `${node.getAttribute("role") || ""} ${node.hasAttribute("data-message-id")}`
        )
      ) {
        continue;
      }
      const text = extractMessageText(node, editor);
      if (text.length < 20) continue;
      let score = 0;
      if (node.matches('[role="article"], article')) score += 30;
      if (node.hasAttribute("data-message-id")) score += 30;
      if (node.matches('[data-testid*="message" i]')) score += 20;
      if (profile?.messages?.some((s) => node.matches(s))) score += 25;
      if (/message|email/i.test(String(node.className || ""))) score += 10;
      if (node.querySelector("time, [datetime]")) score += 8;
      if (
        node.querySelector(
          '[class*="sender" i], [class*="from" i], [aria-label*="from" i]'
        )
      ) {
        score += 8;
      }
      if (node.querySelector("blockquote")) score += 6;
      if (score < 12) continue;
      scored.push({ node, text, score });
    }

    scored.sort((a, b) => b.score - a.score);
    const selected = [];
    for (const item of scored) {
      if (selected.some((s) => s.node.contains(item.node) || item.node.contains(s.node))) {
        continue;
      }
      selected.push(item);
    }
    selected.sort((a, b) =>
      a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1
    );

    let entries = selected.map((item) => {
      const header = messageHeader(item.node);
      return {
        from: header.from,
        date: header.date,
        text: item.text,
        ts: header.ts,
        self: isSelfSender(header.from, header.email, owner),
      };
    });
    if (entries.length >= 2 && entries.every((item) => item.ts !== null)) {
      entries = entries.slice().sort((a, b) => a.ts - b.ts);
    }
    const messages = entries.map(({ ts, ...message }) => message);

    let budget = CFG.maxContextTokens * 4;
    const kept = [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const text = messages[i].text;
      if (text.length > budget) {
        if (!kept.length) {
          kept.unshift({ ...messages[i], text: text.slice(-budget) });
        }
        break;
      }
      budget -= text.length;
      kept.unshift(messages[i]);
      if (kept.length >= 12) break;
    }
    return kept;
  }

  function containerMessage(editor) {
    const selectors = [
      '[class*="thread" i]',
      '[class*="conversation" i]',
      '[class*="reader" i]',
      '[data-testid*="thread" i]',
      '[role="main"]',
      "main",
    ];
    const seen = new Set();
    for (const sel of selectors) {
      let list = [];
      try {
        list = Array.from(document.querySelectorAll(sel));
      } catch {
        continue;
      }
      for (const node of list) {
        if (seen.has(node)) continue;
        seen.add(node);
        if (isOwnElement(node) || node === editor || node.contains(editor)) {
          if (sel !== '[role="main"]' && sel !== "main") continue;
        }
        if (!isVisible(node)) continue;
        const clone = node.cloneNode(true);
        clone
          .querySelectorAll(
            [
              "[data-cc3-host]",
              "[data-cc2-host]",
              "[data-cc2rc-host]",
              'textarea, [contenteditable="true"], [role="textbox"]',
              'button, [role="button"], [role="toolbar"], nav, script, style',
              'input, select, [class*="signature" i], [data-signature]',
              '[class*="attach" i], [role="dialog"]',
            ].join(",")
          )
          .forEach((n) => n.remove());
        let text = normalizeText(clone.innerText || clone.textContent || "");
        if (text.length < 40 || text.length > 6000) continue;
        const explicit = !/^(main|\[role="main"\])$/.test(sel);
        const looksLikeMail =
          /(?:On .{2,200} wrote:|\bFrom:\s|\bSubject:\s|@)/i.test(text);
        if (sel === "main" || sel === '[role="main"]') {
          if (!looksLikeMail) continue;
          if (!/(?:On .{2,200} wrote:|\bFrom:\s)/i.test(text)) {
            if (text.length > 3000) continue;
          }
        } else if (!explicit && !looksLikeMail) {
          continue;
        }
        text = text.slice(-6000);
        return { from: "Conversation", date: "", text };
      }
    }
    return null;
  }

  function editorQuoteMessage(editor, owner = detectOwner(editor)) {
    if (!editor) return null;
    if (editor instanceof HTMLTextAreaElement) {
      const value = String(editor.value || "");
      const match = /(?:^|\n)(On [^\n]{5,300} wrote:[\s\S]*)$/i.exec(value);
      let text = match ? match[1] : "";
      if (!text) {
        const quoted = value
          .split(/\r?\n/)
          .filter((line) => /^\s*>\s*/.test(line));
        if (quoted.length) text = quoted.join("\n");
      }
      text = normalizeText(text.replace(/^\s*>\s?/gm, "")).slice(0, 6000);
      if (text.length < 20) return null;
      return makeQuoteMessage(text, owner);
    }
    const clone = editor.cloneNode(true);
    clone
      .querySelectorAll(
        `${SIGNATURE_IN_EDITOR}, [data-cc3-host], script, style, button, [role="button"]`
      )
      .forEach((n) => n.remove());
    const quotes = Array.from(clone.querySelectorAll(QUOTE_IN_EDITOR));
    let text = quotes.length
      ? quotes
          .map((q) => normalizeText(q.innerText || q.textContent || ""))
          .filter(Boolean)
          .join("\n\n")
      : "";
    if (!text) {
      const all = normalizeText(clone.innerText || clone.textContent || "");
      const match = /(?:^|\n)(On [^\n]{5,300} wrote:[\s\S]*)$/i.exec(all);
      if (match) text = normalizeText(match[1]);
    }
    text = text.slice(0, 6000);
    if (text.length < 20) return null;
    return makeQuoteMessage(text, owner);
  }

  function outlookMessageContainer(node, editor) {
    let container = node;
    for (let i = 0; i < 5 && container.parentElement; i += 1) {
      const parent = container.parentElement;
      if (!parent || parent === document.body || parent === document.documentElement) {
        break;
      }
      if (parent.contains(editor)) break;
      let docs = 0;
      try {
        docs = parent.querySelectorAll('[role="document"]').length;
      } catch {
        docs = 1;
      }
      if (docs > 1) break;
      container = parent;
      if (
        container.querySelector(
          'time, [datetime], [class*="sender" i], [class*="from" i], [aria-label*="from" i], [data-testid*="sender" i]'
        )
      ) {
        break;
      }
    }
    return container;
  }

  function outlookMessageHeader(container) {
    const base = messageHeader(container);
    let from = base.from;
    let date = base.date;
    if (from === "Message" || !date) {
      const header = container.querySelector(
        '[role="heading"], h1, h2, h3, h4, [class*="header" i], [data-testid*="header" i]'
      );
      const text = normalizeText(header?.innerText || header?.textContent || "");
      const fm = text.match(/^\s*From:\s*(.+)$/im);
      const dm = text.match(/^\s*(?:Sent|Date):\s*(.+)$/im);
      if (fm && from === "Message") {
        from = fm[1].split(/\s{2,}|<|\(/)[0].trim().slice(0, 120) || from;
      }
      if (!date && dm) date = dm[1].trim().slice(0, 80);
      if (!date) {
        const dm2 = text.match(
          /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?/i
        );
        if (dm2) date = dm2[0];
      }
    }
    const timeEl = container.querySelector("time[datetime], time, [datetime]");
    const tsRaw = timeEl?.getAttribute?.("datetime") || date;
    const parsed = tsRaw ? Date.parse(tsRaw) : NaN;
    return {
      from: from || "Message",
      date,
      ts: Number.isFinite(parsed) ? parsed : null,
    };
  }

  function outlookMessageNodes(editor, owner = detectOwner(editor)) {
    let nodes = [];
    try {
      nodes = Array.from(document.querySelectorAll('[role="document"]'));
    } catch {
      return [];
    }
    const composeRoot =
      editor?.closest?.(
        '[id^="docking_InitVisiblePart_"], [role="dialog"], [class*="compose" i], [data-testid*="compose" i]'
      ) || null;
    const picked = [];
    const seen = new Set();
    for (const node of nodes) {
      if (isOwnElement(node) || !isVisible(node)) continue;
      if (node === editor || node.contains(editor) || editor?.contains(node)) continue;
      if (composeRoot && composeRoot.contains(node)) continue;
      if (
        node.closest?.(
          '[role="listbox"], [role="option"], [role="complementary"], [id^="docking_InitVisiblePart_"]'
        )
      ) {
        continue;
      }
      const text = extractMessageText(node, editor);
      if (text.length < 20) continue;
      const key = text.slice(0, 400);
      if (seen.has(key)) continue;
      seen.add(key);
      const container = outlookMessageContainer(node, editor);
      const header = outlookMessageHeader(container);
      picked.push({
        node,
        text,
        from: header.from,
        date: header.date,
        ts: header.ts,
        self: isSelfSender(header.from, "", owner),
      });
    }
    if (picked.length >= 2 && picked.every((item) => item.ts !== null)) {
      picked.sort((a, b) => a.ts - b.ts);
    }
    let budget = CFG.maxContextTokens * 4;
    const kept = [];
    for (let i = picked.length - 1; i >= 0; i -= 1) {
      const item = picked[i];
      if (item.text.length > budget) {
        if (!kept.length) {
          kept.unshift({ ...item, text: item.text.slice(-budget) });
        }
        break;
      }
      budget -= item.text.length;
      kept.unshift(item);
      if (kept.length >= 12) break;
    }
    return kept.map((item) => ({
      from: item.from,
      date: item.date,
      text: item.text,
      ...(item.self ? { self: true } : {}),
    }));
  }

  function outlookQuoteMessage(editor, owner = detectOwner(editor)) {
    if (!editor) return null;
    if (editor instanceof HTMLTextAreaElement) {
      const value = String(editor.value || "");
      const match = /(?:^|\n)((?:On [^\n]{5,300} wrote:|From:\s)[\s\S]*)$/i.exec(
        value
      );
      if (!match) return null;
      const text = normalizeText(match[1].replace(/^\s*>\s?/gm, "")).slice(
        0,
        6000
      );
      if (text.length < 20) return null;
      return makeQuoteMessage(text, owner);
    }
    const marker = editor.querySelector('#appendonsend, [id$="appendonsend" i]');
    if (marker && editor.contains(marker)) {
      try {
        const range = document.createRange();
        range.setStartAfter(marker);
        range.setEnd(editor, editor.childNodes.length);
        const text = normalizeText(range.toString()).slice(0, 6000);
        if (text.length >= 20) {
          return makeQuoteMessage(text, owner);
        }
      } catch {
        /* fall through */
      }
    }
    const reply = editor.querySelector('[id*="divRplyFwdMsg" i]');
    if (reply && editor.contains(reply)) {
      const text = normalizeText(reply.innerText || reply.textContent || "").slice(
        0,
        6000
      );
      if (text.length >= 20) {
        return makeQuoteMessage(text, owner);
      }
    }
    const clone = editor.cloneNode(true);
    clone
      .querySelectorAll(
        `${SIGNATURE_IN_EDITOR}, [data-cc3-host], script, style, button, [role="button"]`
      )
      .forEach((n) => n.remove());
    const all = normalizeText(clone.innerText || clone.textContent || "");
    const match = /(?:^|\n)((?:On [^\n]{5,300} wrote:|From:\s)[\s\S]*)$/i.exec(
      all
    );
    if (!match) return null;
    const text = normalizeText(match[1]).slice(0, 6000);
    if (text.length < 20) return null;
    return makeQuoteMessage(text, owner);
  }

  function extractMessages(editor, owner = detectOwner(editor)) {
    if (isOutlookWeb) {
      const messages = outlookMessageNodes(editor, owner);
      if (messages.length) return { messages, source: "messages" };
      const quote =
        outlookQuoteMessage(editor, owner) || editorQuoteMessage(editor, owner);
      if (quote) return { messages: [quote], source: "editor-quote" };
      return { messages: [], source: "none" };
    }
    const messages = messageNodes(editor, owner);
    if (messages.length) return { messages, source: "messages" };
    const quote = editorQuoteMessage(editor, owner);
    if (quote) return { messages: [quote], source: "editor-quote" };
    const fallback = containerMessage(editor);
    if (fallback) return { messages: [fallback], source: "container" };
    return { messages: [], source: "none" };
  }

  function readContext(editor, owner = detectOwner(editor)) {
    const subject = readSubject(editor);
    const extracted = extractMessages(editor, owner);
    return {
      kind: extracted.messages.length ? "reply" : "new",
      subject,
      messages: extracted.messages,
      draftSoFar: readDraftSoFar(editor),
      forward: isForwardSubject(subject),
      source: extracted.source,
    };
  }

  // ---------- Detection / scoring ----------

  function getCandidatePool() {
    const set = new Set();
    const add = (sel) => {
      try {
        document.querySelectorAll(sel).forEach((el) => set.add(el));
      } catch {
        /* ignore invalid selector */
      }
    };
    add(EDITABLE_SELECTOR);
    if (profile?.compose?.length) add(profile.compose.join(","));
    return Array.from(set);
  }

  function nearSendButton(editor) {
    let node = editor.parentElement;
    for (let i = 0; i < 7 && node; i += 1) {
      const controls = node.querySelectorAll(
        'button, [role="button"], input[type="submit"], input[type="button"]'
      );
      for (const c of controls) {
        if (c.contains(editor) || editor.contains(c)) continue;
        const label = [
          c.innerText,
          c.textContent,
          c.getAttribute("aria-label"),
          c.getAttribute("title"),
          c.getAttribute("data-testid"),
          c.value,
        ]
          .filter(Boolean)
          .join(" ");
        if (/\bsend\b/i.test(label)) return true;
      }
      if (node === document.body) break;
      node = node.parentElement;
    }
    return false;
  }

  function evaluateEditor(editor) {
    const fail = (reason) => ({
      editor,
      score: 0,
      accepted: false,
      reasons: [reason],
    });
    if (isOwnElement(editor)) return fail("own_element");
    if (!isEditable(editor)) return fail("not_editable");
    if (isRecipientField(editor)) return fail("recipient_field");
    if (isSearchLike(editor)) return fail("search_like");
    if (!isVisible(editor)) return fail("hidden");
    const rect = editor.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 18) return fail("too_small");
    const tag = editor.tagName;
    const reasons = [];
    let score = 0;

    const aria = `${editor.getAttribute("aria-label") || ""} ${editor.getAttribute("placeholder") || ""} ${editor.getAttribute("name") || ""}`;
    if (tag === "TEXTAREA") {
      score += 6;
      reasons.push("textarea");
      if (/message|body|reply|mail/i.test(aria)) {
        score += 20;
        reasons.push("textarea_message_label");
      }
      if (/message|body/i.test(String(editor.getAttribute("name") || ""))) {
        score += 8;
        reasons.push("textarea_body_name");
      }
    } else {
      score += 10;
      reasons.push("contenteditable");
      if (editor.getAttribute("role") === "textbox") {
        score += 12;
        reasons.push("role_textbox");
      }
      if (/message|body/i.test(aria)) {
        score += 20;
        reasons.push("aria_label_message_body");
      }
      if (
        editor.matches(
          '.ProseMirror, [data-lexical-editor="true"], .cke_editable, .tox-tinymce [contenteditable="true"]'
        )
      ) {
        score += 14;
        reasons.push("rich_editor");
      }
    }

    let profileMatch = false;
    if (
      profile?.compose?.some((sel) => {
        try {
          return editor.matches(sel);
        } catch {
          return false;
        }
      })
    ) {
      score += 80;
      profileMatch = true;
      reasons.push(`profile_${profile.name || "match"}`);
    }
    void profileMatch;

    const docking = editor.closest('[id^="docking_InitVisiblePart_"]');
    if (isOutlookWeb && docking) {
      score += 25;
      reasons.push("in_docking_compose");
    }
    const dialog = editor.closest('[role="dialog"]');
    if (dialog) {
      score += 18;
      reasons.push("in_dialog");
    }
    const region = editor.closest(
      '[class*="compose" i], [id*="compose" i], [data-testid*="compose" i], [aria-label*="compose" i]'
    );
    if (region) {
      score += 16;
      reasons.push("in_compose_region");
    }
    if (findSubjectFor(editor)) {
      score += 14;
      reasons.push("near_subject");
    }
    if (nearSendButton(editor)) {
      score += 18;
      reasons.push("near_send");
    }
    if (rect.width >= 240 && rect.height >= 60) {
      score += 8;
      reasons.push("large_area");
    }
    if (rect.height >= 120) {
      score += 4;
      reasons.push("tall_area");
    }
    if (editor.getAttribute("aria-multiline") === "true") {
      score += 5;
      reasons.push("multiline");
    }
    const accepted = score >= 14;
    if (!accepted) reasons.push("below_threshold");
    debug(
      "candidate",
      editor.tagName,
      Math.round(rect.width),
      Math.round(rect.height),
      score,
      reasons.join(",")
    );
    return { editor, score, accepted, reasons };
  }

  function findComposes() {
    const pool = getCandidatePool();
    const evaluated = pool.map(evaluateEditor).sort((a, b) => b.score - a.score);
    const reportList = evaluated.slice(0, 24).map((item) => {
      const info = pageDiag?.candidateInfo
        ? pageDiag.candidateInfo(item.editor, [])
        : { selector: String(item.editor.tagName || "node").toLowerCase() };
      const reasons = [
        ...new Set([...(info.reasons || []), ...(item.reasons || [])]),
      ];
      return {
        ...info,
        selector:
          info.selector || String(item.editor.tagName || "node").toLowerCase(),
        score: Math.round(item.score),
        accepted: Boolean(item.accepted),
        reasons,
      };
    });
    lastCandidateReport = reportList;
    diag.mergeDetection({ candidates: reportList });

    const out = [];
    for (const item of evaluated) {
      if (!item.accepted) continue;
      if (
        out.some(
          (o) => o.editor.contains(item.editor) || item.editor.contains(o.editor)
        )
      ) {
        continue;
      }
      out.push(item);
      if (out.length >= 4) break;
    }
    out.sort((a, b) =>
      a.editor.compareDocumentPosition(b.editor) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1
    );
    return out.map((o) => o.editor);
  }

  function selectorForNode(el) {
    if (!el) return "";
    if (pageDiag?.describeElement) return pageDiag.describeElement(el);
    return String(el.tagName || "node").toLowerCase();
  }

  function findComposeRoot(editor) {
    if (!editor?.closest) return null;
    return (
      editor.closest(
        '[id^="docking_InitVisiblePart_"], [role="dialog"], form, [class*="compose" i], [data-testid*="compose" i]'
      ) || null
    );
  }

  function subjectDiagnostics(editor) {
    const input = findSubjectFor(editor);
    return {
      found: Boolean(input),
      blank: Boolean(input && !String(input.value || "").trim()),
      selector: input ? selectorForNode(input) : "",
    };
  }

  function contextDiagnostics(editor, context) {
    const detected = {
      composeRootMatched: selectorForNode(findComposeRoot(editor)),
      subject: subjectDiagnostics(editor),
      sendButtonFound: nearSendButton(editor),
      thread: {
        source: context?.source || "none",
        messageCount: context?.messages?.length || 0,
        chars: (context?.messages || []).reduce(
          (total, msg) => total + String(msg.text || "").length,
          0
        ),
        draftSoFarChars: String(context?.draftSoFar || "").length,
        quoteBoundary: isOutlookWeb
          ? outlookQuoteMarker(editor)
          : editor?.querySelector?.(QUOTE_IN_EDITOR)
            ? "quote"
            : editor?.querySelector?.(SIGNATURE_IN_EDITOR)
              ? "signature"
              : "none",
      },
    };
    return detected;
  }

  // ---------- Ports ----------

  function makePort(message, onMessage, terminal = ["done", "error"]) {
    let port;
    try {
      port = chrome.runtime.connect({ name: "compose-copilot" });
    } catch {
      onMessage({ t: "error", message: CHROME_RELOAD });
      return null;
    }
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try {
        port.disconnect();
      } catch {
        /* already gone */
      }
    };
    port.onMessage.addListener((m) => {
      if (closed) return;
      onMessage(m);
      if (terminal.includes(m.t)) {
        closed = true;
        setTimeout(close, 0);
      }
    });
    port.onDisconnect.addListener(() => {
      if (closed) return;
      closed = true;
      onMessage({ t: "error", message: "The background stopped. Try again." });
    });
    try {
      port.postMessage(message);
    } catch {
      onMessage({ t: "error", message: CHROME_RELOAD });
      return null;
    }
    port.__close = close;
    return port;
  }

  function closePort(port) {
    if (port?.__close) port.__close();
  }

  function closeAllPorts() {
    closePort(ui.draftPort);
    closePort(ui.warmupPort);
    closePort(ui.refinePort);
    closePort(ui.variantPort);
    ui.draftPort = null;
    ui.warmupPort = null;
    ui.refinePort = null;
    ui.variantPort = null;
    if (ui.variantFinish) {
      const finish = ui.variantFinish;
      ui.variantFinish = null;
      finish({ aborted: true });
    }
  }

  // ---------- Diagnostics / issue reports ----------

  function buildPageReport(source, symptom) {
    if (!pageDiag?.buildReport) return null;
    return pageDiag.buildReport({
      source,
      symptom,
      adapter: adapterName,
      profile: profile?.name || "",
      sessionSnapshot: diag.snapshot(),
      pageRoots: pageDiag.rootsFor?.(ui.target || lastCompose),
    });
  }

  async function sendReport(report) {
    if (!report || !pageDiag?.sendReportToBackground) {
      return {
        ok: false,
        error: "Reporting is unavailable. Reload the extension and try again.",
      };
    }
    return pageDiag.sendReportToBackground(report);
  }

  async function openReport(symptom = "manual_report") {
    const report = buildPageReport("panel", symptom);
    const res = await sendReport(report);
    if (res?.ok) {
      setStatus(
        res.mode === "report"
          ? "Opening report page…"
          : "Opening GitHub issue draft…"
      );
    } else {
      setStatus(res?.error || "Could not open the report.", true);
    }
    return res;
  }

  // ---------- Notice and sparkle button ----------

  function hideNotice() {
    clearTimeout(noticeTimer);
    if (noticeHost) {
      noticeHost.remove();
      noticeHost = null;
    }
  }

  function showNotice(text) {
    hideNotice();
    noticeHost = document.createElement("div");
    noticeHost.dataset.cc3Host = "notice";
    noticeHost.style.cssText =
      "all:initial;position:fixed;right:0;bottom:0;width:0;height:0;z-index:2147483647;";
    const root = noticeHost.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <div class="n" role="status">
        <div class="msg"></div>
        <div class="actions">
          <button class="nb primary" data-act="report" type="button">Report issue</button>
          <button class="nb" data-act="dismiss" type="button">Dismiss</button>
        </div>
        <div class="nstatus"></div>
      </div>`;
    applyStyles(root, NOTICE_CSS);
    root.querySelector(".msg").textContent = text;
    const reportBtn = root.querySelector('[data-act="report"]');
    const dismissBtn = root.querySelector('[data-act="dismiss"]');
    const statusLine = root.querySelector(".nstatus");
    const host = noticeHost;
    dismissBtn.addEventListener("click", () => {
      host.remove();
      if (noticeHost === host) noticeHost = null;
    });
    reportBtn.addEventListener("click", async () => {
      reportBtn.disabled = true;
      dismissBtn.disabled = true;
      statusLine.textContent = "Preparing report…";
      const report = buildPageReport("notice", "compose_not_found");
      const res = await sendReport(report);
      if (!host.isConnected) return;
      if (res?.ok) {
        statusLine.textContent =
          res.mode === "report"
            ? "Opening report page…"
            : "Opening GitHub issue draft…";
      } else {
        reportBtn.disabled = false;
        dismissBtn.disabled = false;
        statusLine.textContent = res?.error || "Could not open the report.";
      }
    });
    document.documentElement.appendChild(noticeHost);
    diag.event("notice.shown");
  }

  function makeButton(editor) {
    const host = document.createElement("div");
    host.dataset.cc3Host = "button";
    host.style.cssText =
      "all:initial;position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483646;";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `<button class="fab" type="button" aria-label="Draft with Compose Copilot" title="Draft with Compose Copilot">${SPARKLE_SVG}</button>`;
    applyStyles(root, BUTTON_CSS);
    const button = root.querySelector("button");
    button.addEventListener("mousedown", (e) => e.stopPropagation());
    button.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPanel(editor);
    });
    document.documentElement.appendChild(host);
    const entry = { host, root, button };
    buttons.set(editor, entry);
    positionButton(editor, entry);
    return entry;
  }

  function removeButton(editor) {
    const entry = buttons.get(editor);
    if (!entry) return;
    entry.host.remove();
    buttons.delete(editor);
    if (ui.target === editor) closePanel();
  }

  function positionButton(editor, entry) {
    if (!editor?.isConnected) {
      entry.host.hidden = true;
      return;
    }
    const rect = editor.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 20) {
      entry.host.hidden = true;
      return;
    }
    entry.host.hidden = false;
    entry.host.style.left = `${clamp(rect.right - 38, 8, innerWidth - 36)}px`;
    entry.host.style.top = `${clamp(rect.bottom - 40, 8, innerHeight - 36)}px`;
  }

  // ---------- Panel ----------

  function mountPanel() {
    panelHost = document.createElement("div");
    panelHost.dataset.cc3Host = "panel";
    panelHost.style.cssText =
      "all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;";
    panelRoot = panelHost.attachShadow({ mode: "closed" });
    panelRoot.innerHTML = `
      <section class="p" hidden role="dialog" aria-label="Draft with Compose Copilot">
        <div class="head">
          <span class="title">Draft with Compose Copilot</span>
          <button class="report-link" data-do="report" type="button" title="Report a problem with this site">Report</button>
          <button class="badge" data-do="settings" type="button" title="Open setup">loading…</button>
        </div>
        <textarea class="intent" rows="1" spellcheck="false"
          placeholder="e.g. Yes to Thursday, deck by Wed EOD, ask who owns pricing"></textarea>
        <div class="result" hidden>
          <div class="out" aria-live="polite"></div>
          <div class="variants" hidden></div>
          <div class="chips" hidden>
            <button class="chip" data-do="shorter" type="button">Shorter</button>
            <button class="chip" data-do="detailed" type="button">Detailed</button>
            <button class="chip" data-do="formal" type="button">Formal</button>
            <button class="chip" data-do="warmer" type="button">Warmer</button>
            <span class="grow"></span>
            <button class="chip" data-do="subject" type="button" hidden>Subject</button>
            <button class="chip" data-do="variants" type="button" hidden>More options</button>
            <button class="chip" data-do="regen" type="button">Regenerate</button>
            <button class="chip" data-do="undo" type="button">Undo</button>
            <button class="chip" data-do="copy" type="button">Copy</button>
          </div>
          <div class="subject-row" hidden>
            <span class="subject-label">Subject:</span>
            <span class="subject-text"></span>
            <button class="chip" data-do="insert-subject" type="button">Insert subject</button>
            <button class="chip" data-do="dismiss-subject" type="button">Dismiss</button>
          </div>
          <div class="warn" hidden></div>
        </div>
        <div class="bar">
          <span class="status"></span>
          <button class="btn" data-do="retry" type="button" hidden>Retry</button>
          <button class="btn" data-role="setup" data-do="settings" type="button" hidden>Setup</button>
          <button class="btn" data-do="insert" type="button" hidden>Insert</button>
          <button class="btn" data-do="stop" type="button" hidden>Stop</button>
          <button class="btn primary" data-do="generate" type="button">Generate</button>
          <button class="btn ghost" data-do="close" type="button">Close</button>
        </div>
      </section>`;
    applyStyles(panelRoot, PANEL_CSS);
    document.documentElement.appendChild(panelHost);

    panel = panelRoot.querySelector(".p");
    intentEl = panelRoot.querySelector(".intent");
    statusEl = panelRoot.querySelector(".status");
    previewEl = panelRoot.querySelector(".out");
    resultEl = panelRoot.querySelector(".result");
    chipsEl = panelRoot.querySelector(".chips");
    warnEl = panelRoot.querySelector(".warn");
    generateBtn = panelRoot.querySelector('[data-do="generate"]');
    stopBtn = panelRoot.querySelector('[data-do="stop"]');
    insertBtn = panelRoot.querySelector('[data-do="insert"]');
    retryBtn = panelRoot.querySelector('[data-do="retry"]');
    badgeEl = panelRoot.querySelector(".badge");
    setupBtn = panelRoot.querySelector('[data-role="setup"]');
    variantsEl = panelRoot.querySelector(".variants");
    subjectRowEl = panelRoot.querySelector(".subject-row");
    subjectTextEl = panelRoot.querySelector(".subject-text");

    panelRoot.addEventListener(
      "keydown",
      (e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          if (
            ui.state === "generating" ||
            ui.state === "refining" ||
            ui.variantBusy
          ) {
            stopRequest();
          } else {
            closePanel();
          }
          return;
        }
        if (e.altKey && e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
          if (canInsertNow()) {
            e.preventDefault();
            insertDraft(ui.draft || ui.raw, false);
          }
          return;
        }
        if (
          e.target === intentEl &&
          e.key === "Enter" &&
          !e.shiftKey &&
          !e.isComposing &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          if (ui.state === "idle" || ui.state === "error") generate();
          else if (ui.state === "done" && ui.draft && !ui.dirty) regenerate();
        }
      },
      true
    );
    panelRoot.addEventListener("keyup", (e) => e.stopPropagation(), true);
    panelRoot.addEventListener("keypress", (e) => e.stopPropagation(), true);

    panelRoot.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      handleAction(b.dataset.do);
    });

    intentEl.addEventListener("input", () => {
      intentEl.style.height = "auto";
      intentEl.style.height = `${Math.min(96, intentEl.scrollHeight)}px`;
      if (!ui.open || ui.state !== "done" || ui.dirty || !ui.lastIntent) return;
      if (currentIntent() === ui.lastIntent) {
        updateChips();
        if ((statusEl?.textContent || "").startsWith("Context changed")) {
          setStatus(
            ui.inserted
              ? "Draft matches the context again."
              : "Draft ready — review, then click Insert."
          );
        }
        return;
      }
      ui.variants = [];
      ui.activeVariant = 0;
      ui.subjectSuggestion = "";
      renderSubjectRow();
      renderVariantTabs();
      setStatus("Context changed — press Enter or Regenerate to update the draft.");
      updateChips();
    });

    document.addEventListener(
      "mousedown",
      (e) => {
        if (!ui.open) return;
        if (e.composedPath().includes(panelHost)) return;
        if (
          ui.state === "generating" ||
          ui.state === "refining" ||
          ui.variantBusy
        ) {
          return;
        }
        closePanel();
      },
      true
    );
  }

  function handleAction(action) {
    switch (action) {
      case "generate":
        generate();
        break;
      case "stop":
        stopRequest();
        break;
      case "close":
        closePanel();
        break;
      case "insert": {
        const text = ui.draft || ui.raw;
        if (text) insertDraft(text, false);
        break;
      }
      case "shorter":
      case "detailed":
      case "formal":
      case "warmer":
        refine(action);
        break;
      case "regen":
        regenerate();
        break;
      case "undo":
        undoInsert();
        break;
      case "copy":
        copyDraft();
        break;
      case "variants":
        requestVariants();
        break;
      case "subject":
        requestSubject();
        break;
      case "insert-subject":
        insertSubjectSuggestion();
        break;
      case "dismiss-subject":
        ui.subjectSuggestion = "";
        renderSubjectRow();
        updateChips();
        setStatus("Subject suggestion dismissed.");
        break;
      case "retry":
        runRetry();
        break;
      case "report":
        openReport(ui.reportSymptom || "manual_report");
        break;
      case "settings":
        openOptions();
        break;
      default:
        break;
    }
  }

  function setStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle("err", isError);
    placePanel();
  }

  function showPreview(text) {
    if (!previewEl) return;
    previewEl.textContent = text;
    resultEl.hidden = false;
    const nearBottom =
      previewEl.scrollTop + previewEl.clientHeight >= previewEl.scrollHeight - 24;
    if (nearBottom) previewEl.scrollTop = previewEl.scrollHeight;
    chipsEl.hidden = false;
    updateChips();
    placePanel();
  }

  function schedulePreview(text) {
    ui.raw = text;
    if (ui.previewRaf) return;
    ui.previewRaf = requestAnimationFrame(() => {
      ui.previewRaf = 0;
      showPreview(ui.raw);
    });
  }

  function updateChips() {
    if (!chipsEl) return;
    const draftReady =
      Boolean(ui.draft) &&
      !ui.inserted &&
      (ui.state === "done" || ui.state === "idle" || ui.state === "error");
    const canEdit = Boolean(
      (ui.inserted || draftReady) &&
        !ui.dirty &&
        ui.state === "done" &&
        !ui.variantBusy
    );
    const canUndo = Boolean(
      ui.inserted && !ui.dirty && ui.state === "done" && !ui.variantBusy
    );
    chipsEl.querySelector('[data-do="shorter"]').disabled = !canEdit;
    chipsEl.querySelector('[data-do="detailed"]').disabled = !canEdit;
    chipsEl.querySelector('[data-do="formal"]').disabled = !canEdit;
    chipsEl.querySelector('[data-do="warmer"]').disabled = !canEdit;
    const regenBtn = chipsEl.querySelector('[data-do="regen"]');
    regenBtn.disabled = !canEdit;
    regenBtn.classList.toggle(
      "attention",
      Boolean(ui.lastIntent) && currentIntent() !== ui.lastIntent
    );
    chipsEl.querySelector('[data-do="undo"]').disabled = !canUndo;
    chipsEl.querySelector('[data-do="copy"]').disabled = !(ui.raw || ui.draft);
    const moreBtn = chipsEl.querySelector('[data-do="variants"]');
    if (moreBtn) {
      const hasOne = ui.variants.length > 0;
      const available = canEdit && hasOne && ui.variants.length < 3;
      if (supportsVariants) {
        moreBtn.hidden = !available;
        moreBtn.disabled = ui.variantBusy;
        moreBtn.title = "Generate two more options";
      } else {
        moreBtn.hidden = !(hasOne && ui.variants.length <= 1 && ui.state === "done");
        moreBtn.disabled = true;
        moreBtn.title = "Draft variants are not available on Local CPU";
      }
    }
    const subjectBtn = chipsEl.querySelector('[data-do="subject"]');
    if (subjectBtn) {
      subjectBtn.hidden = !(
        Boolean(ui.draft || ui.raw) &&
        !ui.dirty &&
        ui.state === "done" &&
        !ui.variantBusy &&
        subjectIsBlank()
      );
      subjectBtn.disabled = ui.subjectLoading;
    }
    chipsEl.hidden = !(ui.raw || ui.draft || ui.inserted);
    if (insertBtn) {
      insertBtn.hidden = !draftReady;
      insertBtn.classList.toggle("primary", draftReady);
    }
    if (retryBtn) {
      retryBtn.hidden =
        !ui.retryAction ||
        ui.state === "generating" ||
        ui.state === "refining" ||
        ui.variantBusy ||
        ui.subjectLoading;
    }
    if (generateBtn) {
      generateBtn.hidden =
        Boolean(ui.inserted) ||
        ui.state === "generating" ||
        ui.state === "refining" ||
        ui.variantBusy ||
        draftReady;
      generateBtn.classList.toggle("primary", !draftReady);
    }
    renderVariantTabs();
    renderSubjectRow();
  }

  function canInsertNow() {
    return Boolean(
      ui.open &&
        (ui.draft || ui.raw) &&
        !ui.inserted &&
        !ui.dirty &&
        ui.state === "done" &&
        !ui.variantBusy
    );
  }

  function setRetry(fn) {
    ui.retryAction = typeof fn === "function" ? fn : null;
    if (retryBtn) retryBtn.hidden = !ui.retryAction;
  }

  function clearRetry() {
    setRetry(null);
  }

  function runRetry() {
    const fn = ui.retryAction;
    if (!fn) return;
    clearRetry();
    fn();
  }

  function getSubjectInput() {
    if (ui.subjectEl?.isConnected && isVisible(ui.subjectEl)) return ui.subjectEl;
    ui.subjectEl = findSubjectFor(ui.target);
    return ui.subjectEl;
  }

  function subjectIsBlank() {
    const input = getSubjectInput();
    return Boolean(
      input &&
        !String(input.value || "").trim() &&
        ui.context?.kind === "new" &&
        !ui.context?.forward
    );
  }

  function renderSubjectRow() {
    if (!subjectRowEl || !subjectTextEl) return;
    const input = getSubjectInput();
    if (!ui.subjectSuggestion || !input || String(input.value || "").trim()) {
      subjectRowEl.hidden = true;
      subjectTextEl.textContent = "";
      return;
    }
    subjectTextEl.textContent = ui.subjectSuggestion;
    subjectRowEl.hidden = false;
  }

  function renderVariantTabs() {
    if (!variantsEl) return;
    const count = ui.variants.filter(Boolean).length;
    variantsEl.hidden = count <= 1;
    if (count <= 1) {
      variantsEl.textContent = "";
      return;
    }
    variantsEl.textContent = "";
    for (let i = 0; i < ui.variants.length; i += 1) {
      if (!ui.variants[i]) continue;
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `variant-tab${i === ui.activeVariant ? " active" : ""}`;
      tab.textContent = `Option ${i + 1}`;
      tab.disabled = ui.variantBusy || ui.state === "refining";
      tab.addEventListener("click", () => selectVariant(i));
      variantsEl.appendChild(tab);
    }
  }

  function selectVariant(index) {
    if (ui.variantBusy || ui.dirty || ui.state !== "done") return;
    const variant = ui.variants[index];
    if (!variant) return;
    ui.activeVariant = index;
    ui.raw = variant.text;
    ui.draft = variant.text;
    ui.warnings = [...(variant.warnings || [])];
    ui.stats = variant.stats || null;
    if (variant.provider) {
      setBadge(variant.provider, variant.model, Boolean(variant.fallback));
    }
    showPreview(variant.text);
    setWarn(ui.warnings);
    if (ui.inserted) {
      if (replaceInserted(variant.text)) {
        setStatus(`Showing option ${index + 1}.`);
      } else {
        setStatus("Couldn't switch the inserted draft. Undo and insert again.", true);
      }
    } else {
      setStatus(`Option ${index + 1} selected — review, then click Insert.`);
    }
    updateChips();
  }

  function bindSubjectInput() {
    const input = getSubjectInput();
    if (!input || input.dataset.cc3SubjectBound) return;
    input.dataset.cc3SubjectBound = "1";
    input.addEventListener("input", () => {
      if (!ui.open) return;
      if (String(input.value || "").trim()) ui.subjectSuggestion = "";
      renderSubjectRow();
      updateChips();
    });
  }

  function requestSubject() {
    if (ui.subjectLoading) return;
    if (!configured) {
      setStatus("Set up Compose Copilot first.", true);
      openOptions();
      return;
    }
    const input = getSubjectInput();
    if (!input || String(input.value || "").trim()) {
      ui.reportSymptom = "subject_not_found";
      diag.event("subject.missing", {
        inputFound: Boolean(input),
        blank: subjectIsBlank(),
      });
      return;
    }
    if (!(ui.draft || ui.raw)) return;
    const intent = currentIntent();
    if (!intent && !(ui.context?.messages?.length)) {
      intentEl.focus();
      setStatus("Type what you want to say first.", true);
      return;
    }
    ui.subjectLoading = true;
    ui.reportSymptom = "manual_report";
    setRetry(() => requestSubject());
    setStatus("Suggesting subject…");
    diag.event("subject.start");
    diag.setSession({ lastAction: "subject", lastError: "" });
    updateChips();
    try {
      chrome.runtime.sendMessage(
        {
          type: "subject",
          payload: {
            kind: ui.context.kind,
            subject: ui.context.subject,
            messages: ui.context.messages,
            intent,
            draft: ui.draft || ui.raw,
            owner: ui.owner || {},
          },
        },
        (res) => {
          ui.subjectLoading = false;
          if (!ui.open) return;
          if (chrome.runtime.lastError || !res) {
            setStatus(
              chrome.runtime.lastError?.message || "Could not suggest a subject.",
              true
            );
            updateChips();
            return;
          }
          if (!res.ok) {
            if (res.setup) {
              configured = false;
              if (setupBtn) setupBtn.hidden = false;
              if (generateBtn) generateBtn.disabled = true;
            }
            ui.reportSymptom = "subject_insert_failed";
            diag.event("subject.error", { message: res.error || "unknown" });
            diag.setSession({
              lastAction: "subject",
              lastError: res.error || "Could not suggest a subject.",
            });
            setStatus(res.error || "Could not suggest a subject.", true);
            updateChips();
            return;
          }
          const current = getSubjectInput();
          if (!current || String(current.value || "").trim()) {
            clearRetry();
            updateChips();
            return;
          }
          ui.subjectSuggestion = res.subject || "";
          clearRetry();
          if (res.provider) setBadge(res.provider, res.model, Boolean(res.fallback));
          diag.event("subject.done", { chars: ui.subjectSuggestion.length });
          diag.setSession({ lastAction: "subject", lastError: "" });
          renderSubjectRow();
          setStatus("Subject suggested — click Insert subject.");
          updateChips();
        }
      );
    } catch (err) {
      ui.subjectLoading = false;
      setStatus(err?.message || "Could not suggest a subject.", true);
      updateChips();
    }
  }

  function setNativeValue(input, value) {
    try {
      const proto = Object.getPrototypeOf(input);
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      if (desc?.set) {
        desc.set.call(input, value);
        return;
      }
    } catch {
      /* fall through */
    }
    input.value = value;
  }

  function insertSubjectSuggestion() {
    const input = getSubjectInput();
    if (!input || !ui.subjectSuggestion) {
      ui.reportSymptom = "subject_not_found";
      diag.event("subject.insert_failed", { reason: "input_missing" });
      setStatus("Subject field is no longer available.", true);
      return;
    }
    setNativeValue(input, ui.subjectSuggestion);
    try {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {
      /* ignore */
    }
    ui.subjectSuggestion = "";
    ui.reportSymptom = "manual_report";
    diag.event("subject.inserted");
    diag.setSession({ subjectBlank: false, lastAction: "subject", lastError: "" });
    renderSubjectRow();
    updateChips();
    setStatus("Subject inserted.");
    input.focus?.();
  }

  function requestVariant(index, intent) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        ui.variantFinish = null;
        ui.variantPort = null;
        resolve(value);
      };
      ui.variantFinish = finish;
      let port = null;
      try {
        port = makePort(
          {
            type: "draft",
            payload: { ...payloadForDraft(intent), variant: index + 1 },
          },
          (m) => {
            if (m.t === "meta") {
              if (m.provider) setBadge(m.provider, m.model, m.fallback);
            } else if (m.t === "fallback") {
              setStatus(
                `${m.from || "Cloud"} unavailable — using ${m.to || m.provider || "local fallback"}…`
              );
            } else if (m.t === "done") {
              finish({
                variant: {
                  text: String(m.text || "").trim(),
                  warnings: m.warnings || [],
                  stats: m.stats || null,
                  provider: m.provider || "",
                  model: m.model || "",
                  fallback: Boolean(m.fallback),
                },
              });
            } else if (m.t === "error") {
              if (m.setup) {
                configured = false;
                if (setupBtn) setupBtn.hidden = false;
                if (generateBtn) generateBtn.disabled = true;
              }
              finish({ error: m.message || "Something went wrong." });
            }
          }
        );
      } catch (err) {
        finish({ error: err?.message || "Could not start the request." });
        return;
      }
      if (!port) {
        finish({ error: CHROME_RELOAD });
        return;
      }
      ui.variantPort = port;
    });
  }

  async function requestVariants() {
    if (
      !supportsVariants ||
      ui.variantBusy ||
      ui.state !== "done" ||
      ui.dirty ||
      ui.variants.length >= 3
    ) {
      return;
    }
    if (!configured) {
      setStatus("Set up Compose Copilot first.", true);
      openOptions();
      return;
    }
    const intent = currentIntent();
    if (!intent) {
      intentEl.focus();
      setStatus("Type what you want to say first.", true);
      return;
    }
    if (ui.lastIntent && intent !== ui.lastIntent) {
      setStatus("Context changed — press Enter or Regenerate first.", true);
      return;
    }
    ui.variantBusy = true;
    clearRetry();
    setBusy(true);
    diag.event("variants.start", { existing: ui.variants.filter(Boolean).length });
    diag.setSession({ lastAction: "variants", lastError: "" });
    updateChips();
    try {
      for (let i = 0; i < 3; i += 1) {
        if (ui.variants[i]) continue;
        if (!ui.open) return;
        setStatus(`Writing option ${i + 1} of 3…`);
        updateChips();
        const res = await requestVariant(i, intent);
        if (!ui.open) return;
        if (res.aborted) return;
        if (res.error) {
          ui.variantBusy = false;
          setBusy(false);
          setRetry(() => requestVariants());
          ui.reportSymptom = "provider_error";
          diag.event("variants.error", { message: res.error || "unknown" });
          diag.setSession({
            lastAction: "variants",
            lastError: res.error || "Could not generate options.",
          });
          setStatus(res.error, true);
          updateChips();
          return;
        }
        if (!res.variant.text) {
          ui.variantBusy = false;
          setBusy(false);
          setRetry(() => requestVariants());
          ui.reportSymptom = "provider_error";
          diag.event("variants.empty");
          diag.setSession({
            lastAction: "variants",
            lastError: "The model returned nothing.",
          });
          setStatus("The model returned nothing. Try again.", true);
          updateChips();
          return;
        }
        ui.variants[i] = res.variant;
        renderVariantTabs();
      }
      ui.variantBusy = false;
      clearRetry();
      setBusy(false);
      diag.event("variants.done", {
        options: ui.variants.filter(Boolean).length,
      });
      diag.setSession({ lastAction: "variants", lastError: "" });
      renderVariantTabs();
      updateChips();
      setStatus("3 options ready — pick one, then click Insert.");
    } catch (err) {
      ui.variantBusy = false;
      setBusy(false);
      setRetry(() => requestVariants());
      ui.reportSymptom = "provider_error";
      diag.event("variants.error", { message: err?.message || "unknown" });
      diag.setSession({
        lastAction: "variants",
        lastError: err?.message || "Could not generate options.",
      });
      setStatus(err?.message || "Could not generate options.", true);
      updateChips();
    }
  }

  function updateActiveVariant(text, warnings, meta = {}) {
    const index = ui.activeVariant;
    if (!ui.variants[index]) return;
    ui.variants[index] = {
      ...ui.variants[index],
      text,
      warnings: [...(warnings || [])],
      stats: meta.stats || ui.variants[index].stats || null,
      provider: meta.provider || ui.variants[index].provider || "",
      model: meta.model || ui.variants[index].model || "",
      fallback: meta.fallback ?? ui.variants[index].fallback ?? false,
    };
    renderVariantTabs();
  }

  function setWarn(warnings) {
    ui.warnings = warnings || [];
    if (!warnEl) return;
    if (ui.warnings.length) {
      warnEl.textContent = ui.warnings.join(" ");
      warnEl.hidden = false;
    } else {
      warnEl.textContent = "";
      warnEl.hidden = true;
    }
  }

  function setBusy(busy) {
    generateBtn.hidden = busy;
    stopBtn.hidden = !busy;
  }

  function setBadge(provider, model, fallback = false) {
    if (!badgeEl) return;
    const label = `${provider || "Model"}${model ? ` · ${model}` : ""}`;
    badgeEl.textContent = label;
    badgeEl.title = fallback ? `Fallback: ${label}` : `Active: ${label}`;
  }

  function openOptions() {
    try {
      const opened = chrome.runtime.openOptionsPage?.();
      opened?.catch?.(() => {
        window.open(chrome.runtime.getURL("options/options.html"), "_blank");
      });
    } catch {
      window.open(chrome.runtime.getURL("options/options.html"), "_blank");
    }
  }

  function loadStatus() {
    try {
      chrome.runtime.sendMessage({ type: "status" }, (res) => {
        if (chrome.runtime.lastError || !res || res.error) return;
        configured = Boolean(res.configured);
        localProfile = res.cloud === false;
        supportsVariants = res.supportsVariants !== false;
        setBadge(
          res.providerLabel,
          res.configured ? res.model : "setup needed",
          false
        );
        if (setupBtn) setupBtn.hidden = configured;
        if (generateBtn) generateBtn.disabled = !configured;
        updateChips();
        if (configured && localProfile && ui.open && ui.state === "idle") {
          startWarmup();
        }
        const current = statusEl?.textContent || "";
        if (!configured && ui.open && ui.state === "idle") {
          setStatus("Set up Compose Copilot to start.", true);
        } else if (
          configured &&
          ui.open &&
          ui.state === "idle" &&
          current.startsWith("Checking setup")
        ) {
          setStatus(
            ui.context?.messages?.length
              ? "Thread ready. One line, then Enter."
              : "No thread — writing from your instruction."
          );
        }
      });
    } catch {
      /* background not ready */
    }
  }

  // ---------- Insertion ----------

  function dispatchInput(el, inputType = "insertText", data = null) {
    try {
      el.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType,
          data: typeof data === "string" ? data : null,
        })
      );
    } catch {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function textareaPlan(ta, text) {
    const value = String(ta.value || "");
    const limit = draftTextLimit(value);
    const start = typeof ta.selectionStart === "number" ? ta.selectionStart : 0;
    const end = typeof ta.selectionEnd === "number" ? ta.selectionEnd : 0;
    const focused = document.activeElement === ta;
    if (focused && end > start && end <= limit) {
      return { start, end, inserted: text };
    }
    const draft = value.slice(0, limit);
    if (!draft.trim()) {
      if (limit > 0) return { start: 0, end: 0, inserted: `${text}\n\n` };
      return { start: 0, end: 0, inserted: text };
    }
    if (limit >= value.length) {
      const sep = /\n\n$/.test(value) ? "" : /\n$/.test(value) ? "\n" : "\n\n";
      return { start: value.length, end: value.length, inserted: `${sep}${text}` };
    }
    let pos = limit;
    while (pos > 0 && /\s/.test(draft[pos - 1])) pos -= 1;
    return { start: pos, end: pos, inserted: `\n\n${text}` };
  }

  function textareaInsert(ta, text) {
    if (!ta || !ta.isConnected || ta.disabled || ta.readOnly) return null;
    const value = String(ta.value || "");
    const originalSelStart = ta.selectionStart;
    const originalSelEnd = ta.selectionEnd;
    const selectionDirection = ta.selectionDirection || "none";
    const scrollTop = ta.scrollTop;
    const plan = textareaPlan(ta, text);
    const next = value.slice(0, plan.start) + plan.inserted + value.slice(plan.end);
    setNativeValue(ta, next);
    const caret = plan.start + plan.inserted.length;
    try {
      ta.setSelectionRange(caret, caret);
    } catch {
      /* ignore */
    }
    ta.focus();
    ta.scrollTop = scrollTop;
    dispatchInput(ta, "insertText", plan.inserted);
    try {
      ta.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {
      /* ignore */
    }
    return {
      mode: "textarea",
      editor: ta,
      text,
      originalValue: value,
      originalSelStart,
      originalSelEnd,
      selectionDirection,
      scrollTop,
      insertedStart: plan.start,
      insertedEnd: caret,
    };
  }

  function endOfDraftRange(editor, stop) {
    const region = document.createRange();
    region.selectNodeContents(editor);
    if (stop && editor.contains(stop)) region.setEndBefore(stop);
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      if (stop && !region.intersectsNode(node)) continue;
      last = node;
    }
    if (last) {
      const r = document.createRange();
      r.setStart(last, last.nodeValue.length);
      r.collapse(true);
      return r;
    }
    return null;
  }

  function editableInsertRange(editor) {
    const stop = editorStopNode(editor);
    const draft = readDraftSoFar(editor);
    if (!stop) {
      const sel = getSelection();
      if (sel?.rangeCount) {
        const r = sel.getRangeAt(0);
        const node = r.commonAncestorContainer;
        if (node === editor || editor.contains(node)) return r.cloneRange();
      }
    }
    if (draft) {
      const r = endOfDraftRange(editor, stop);
      if (r) return r;
    }
    const r = document.createRange();
    r.selectNodeContents(editor);
    if (stop && editor.contains(stop)) {
      r.setEndBefore(stop);
      r.collapse(false);
    } else {
      r.collapse(false);
    }
    return r;
  }

  function insertEditableLines(text) {
    const lines = String(text).split("\n");
    let any = false;
    for (let i = 0; i < lines.length; i += 1) {
      if (i) {
        try {
          document.execCommand("insertParagraph", false, null);
          any = true;
        } catch {
          /* ignore */
        }
      }
      if (lines[i]) {
        let ok = false;
        try {
          ok = document.execCommand("insertText", false, lines[i]);
        } catch {
          ok = false;
        }
        any = any || ok;
      }
    }
    return any;
  }

  function editableFallbackInsert(editor, range, text) {
    const lines = String(text).split("\n");
    const frag = document.createDocumentFragment();
    for (let i = 0; i < lines.length; i += 1) {
      if (i) frag.appendChild(document.createElement("br"));
      if (lines[i]) frag.appendChild(document.createTextNode(lines[i]));
    }
    const last = frag.lastChild;
    range.deleteContents();
    range.insertNode(frag);
    const after = document.createRange();
    if (last) {
      after.setStartAfter(last);
    } else {
      after.setStart(range.startContainer, range.startOffset);
    }
    after.collapse(true);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(after);
    dispatchInput(editor, "insertText", text);
  }

  function editableInsert(editor, text) {
    if (!isEditable(editor) || !isVisible(editor)) return null;
    const originalHtml = editor.innerHTML;
    const range = editableInsertRange(editor);
    if (!range) return null;
    const hadDraft = Boolean(readDraftSoFar(editor));
    const replacingSelection = !range.collapsed;
    editor.focus();
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const beforeHtml = editor.innerHTML;
    const beforeText = normalizeText(editor.innerText || editor.textContent || "");

    ui.inserting = true;
    ui.suppressInputUntil = Date.now() + 350;
    try {
      if (hadDraft && !replacingSelection) {
        try {
          document.execCommand("insertParagraph", false, null);
        } catch {
          /* ignore */
        }
      }
      insertEditableLines(text);
    } finally {
      ui.inserting = false;
    }

    const afterText = normalizeText(editor.innerText || editor.textContent || "");
    if (afterText === beforeText) {
      ui.inserting = true;
      ui.suppressInputUntil = Date.now() + 350;
      try {
        const r = editableInsertRange(editor);
        if (r) editableFallbackInsert(editor, r, text);
      } finally {
        ui.inserting = false;
      }
      if (normalizeText(editor.innerText || editor.textContent || "") === beforeText) {
        return null;
      }
    }
    return {
      mode: "contenteditable",
      text,
      editor,
      originalHtml: originalHtml || beforeHtml,
    };
  }

  function insertVia(editor, text) {
    if (editor instanceof HTMLTextAreaElement) return textareaInsert(editor, text);
    return editableInsert(editor, text);
  }

  function restoreOriginal(entry, { silent = false } = {}) {
    if (!entry) return false;
    if (entry.mode === "textarea") {
      const ta = entry.editor || ui.target;
      if (!ta?.isConnected) return false;
      ui.inserting = true;
      ui.suppressInputUntil = Date.now() + 350;
      try {
        setNativeValue(ta, entry.originalValue);
        try {
          ta.setSelectionRange(entry.originalSelStart, entry.originalSelEnd, entry.selectionDirection);
        } catch {
          /* ignore */
        }
        ta.scrollTop = entry.scrollTop || 0;
        ta.focus();
        if (!silent) {
          dispatchInput(ta);
          try {
            ta.dispatchEvent(new Event("change", { bubbles: true }));
          } catch {
            /* ignore */
          }
        }
      } finally {
        ui.inserting = false;
      }
      return true;
    }
    if (entry.mode === "contenteditable") {
      const editor = entry.editor || ui.target;
      if (!editor?.isConnected) return false;
      ui.inserting = true;
      ui.suppressInputUntil = Date.now() + 350;
      try {
        editor.innerHTML = entry.originalHtml;
        editor.focus();
        if (!silent) dispatchInput(editor);
      } catch {
        return false;
      } finally {
        ui.inserting = false;
      }
      return true;
    }
    return false;
  }

  function insertDraft(text, auto) {
    if (!ui.open || !ui.target?.isConnected) return false;
    if (!text) return false;
    diag.event("insert.attempt");
    diag.setSession({ insertAttempted: true, lastAction: "insert" });
    const entry = insertVia(ui.target, text);
    if (!entry) {
      ui.reportSymptom = "insert_failed";
      diag.event("insert.failed", { reason: "editor_unchanged" });
      diag.setSession({
        insertSucceeded: false,
        lastError: "Couldn't insert into this editor.",
      });
      setStatus("Couldn't insert into this editor. Use Copy instead.", true);
      return false;
    }
    entry.editor = ui.target;
    ui.inserted = entry;
    ui.draft = text;
    ui.raw = text;
    ui.state = "done";
    ui.dirty = false;
    diag.event("insert.done", { method: entry.mode, chars: text.length });
    diag.setSession({
      insertAttempted: true,
      insertSucceeded: true,
      insertMethod: entry.mode,
      lastError: "",
    });
    ui.reportSymptom = "manual_report";
    showPreview(text);
    insertBtn.hidden = true;
    updateChips();
    setStatus(
      `Inserted · ${(text.match(/\S+/g) || []).length} words${auto ? "" : ""}`
    );
    try {
      ui.target.focus();
    } catch {
      /* ignore */
    }
    return true;
  }

  function removeInserted() {
    if (!ui.inserted) return false;
    const ok = restoreOriginal(ui.inserted);
    if (ok) ui.inserted = null;
    return ok;
  }

  function undoInsert() {
    if (!ui.inserted) return;
    const text = ui.inserted.text;
    diag.event("undo.attempt");
    diag.setSession({ undoAttempted: true, lastAction: "undo" });
    if (removeInserted()) {
      ui.state = "done";
      ui.draft = text;
      ui.raw = text;
      ui.dirty = false;
      ui.reportSymptom = "manual_report";
      diag.event("undo.done");
      diag.setSession({ undoSucceeded: true, lastError: "" });
      showPreview(text);
      setStatus("Draft removed. The intent is still here; Insert puts it back.");
      updateChips();
    } else {
      ui.reportSymptom = "undo_failed";
      diag.event("undo.failed");
      diag.setSession({
        undoSucceeded: false,
        lastError: "Couldn't remove the draft automatically.",
      });
      setStatus("Couldn't remove the draft automatically. Undo with Ctrl+Z.", true);
    }
  }

  function replaceInserted(text) {
    if (!ui.inserted || !ui.target?.isConnected) return false;
    const original = ui.inserted;
    if (!restoreOriginal(original, { silent: true })) return false;
    const fresh = insertVia(ui.target, text);
    if (!fresh) {
      restoreOriginal(original, { silent: true });
      ui.inserted = original;
      return false;
    }
    ui.inserted = fresh;
    ui.draft = text;
    ui.raw = text;
    ui.dirty = false;
    showPreview(text);
    try {
      ui.target.focus();
    } catch {
      /* ignore */
    }
    return true;
  }

  // ---------- Generate / refine / stop ----------

  function currentIntent() {
    return intentEl ? intentEl.value.trim() : "";
  }

  function payloadForDraft(intent) {
    return {
      kind: ui.context.kind,
      subject: ui.context.subject,
      messages: ui.context.messages,
      intent,
      draftSoFar: readDraftSoFar(ui.target),
      maxContextTokens: CFG.maxContextTokens,
      sessionId: ui.sessionId,
      owner: ui.owner || {},
    };
  }

  function startWarmup() {
    if (!configured || !localProfile) return;
    if (ui.context?.kind !== "reply" || !ui.context.messages?.length) return;
    const payload = {
      kind: ui.context.kind,
      subject: ui.context.subject,
      messages: ui.context.messages,
      draftSoFar: ui.context.draftSoFar,
      maxContextTokens: CFG.maxContextTokens,
      sessionId: ui.sessionId,
      owner: ui.owner || {},
    };
    setStatus("Warming model…");
    ui.warmupPort = makePort(
      { type: "warmup", payload },
      (m) => {
        if (m.t === "warmupDone") {
          ui.warmupPort = null;
          if (ui.open && ui.state === "idle") {
            setStatus("Thread ready. One line, then Enter.");
          }
        } else if (m.t === "error") {
          ui.warmupPort = null;
          if (ui.open && ui.state === "idle") setStatus(m.message, true);
        }
      },
      ["warmupDone", "error"]
    );
  }

  function generate() {
    if (!ui.open || !ui.target?.isConnected) return;
    if (!configured) {
      setStatus("Set up Compose Copilot first.", true);
      openOptions();
      return;
    }
    if (ui.state === "generating" || ui.state === "refining" || ui.variantBusy) return;
    if (ui.state === "done" && ui.inserted) return;
    const intent = intentEl.value.trim();
    if (!intent) {
      intentEl.focus();
      setStatus("Type what you want to say first.", true);
      return;
    }

    ui.state = "generating";
    ui.raw = "";
    ui.draft = "";
    ui.warnings = [];
    ui.inserted = null;
    ui.original = "";
    ui.dirty = false;
    ui.variants = [];
    ui.activeVariant = 0;
    ui.subjectSuggestion = "";
    ui.lastIntent = intent;
    ui.startDraft = readDraftSoFar(ui.target);
    ui.context.draftSoFar = ui.startDraft;
    lastIntent.set(ui.target, intent);
    clearRetry();
    diag.event("generate.start", {
      messages: ui.context.messages.length,
      draftChars: ui.startDraft.length,
    });
    diag.setSession({
      state: "generating",
      lastAction: "generate",
      lastError: "",
      draftSoFarChars: ui.startDraft.length,
    });
    debug("generate", {
      intentChars: intent.length,
      contextMessages: ui.context.messages.length,
      draftChars: ui.startDraft.length,
    });

    resultEl.hidden = false;
    previewEl.textContent = "";
    chipsEl.hidden = true;
    variantsEl.hidden = true;
    subjectRowEl.hidden = true;
    warnEl.hidden = true;
    insertBtn.hidden = true;
    setBusy(true);
    setStatus("Drafting…");
    updateChips();
    placePanel();

    clearTimeout(ui.waitTimer);
    ui.waitTimer = setTimeout(() => {
      if (ui.state === "generating" && !ui.raw) setStatus("Waiting for the model…");
    }, 2000);

    ui.draftPort = makePort(
      { type: "draft", payload: payloadForDraft(intent) },
      (m) => {
        if (m.t === "chunk") {
          if (ui.state !== "generating") return;
          clearTimeout(ui.waitTimer);
          if (statusEl.textContent !== "Drafting…") setStatus("Drafting…");
          schedulePreview(ui.raw + m.v);
        } else if (m.t === "firstToken") {
          clearTimeout(ui.waitTimer);
          if (ui.state === "generating") setStatus("Drafting…");
        } else if (m.t === "meta") {
          setBadge(m.provider, m.model, m.fallback);
          diag.event("provider.meta", {
            provider: m.provider || "",
            model: m.model || "",
            fallback: Boolean(m.fallback),
          });
        } else if (m.t === "fallback") {
          diag.event("provider.fallback", {
            from: m.from || "",
            to: m.to || m.provider || "",
          });
          if (ui.state === "generating") {
            setStatus(
              `${m.from || "Cloud"} unavailable — using ${m.to || m.provider || "local fallback"}…`
            );
          }
        } else if (m.t === "phase" && m.phase === "grounding") {
          if (ui.state === "generating") setStatus("Checking facts…");
        } else if (m.t === "done") {
          clearTimeout(ui.waitTimer);
          handleDone(m);
        } else if (m.t === "error") {
          clearTimeout(ui.waitTimer);
          if (m.setup) {
            configured = false;
            if (setupBtn) setupBtn.hidden = false;
            if (generateBtn) generateBtn.disabled = true;
          }
          setRetry(() => generate());
          handleError(m.message);
        }
      }
    );
  }

  function handleDone(m) {
    if (ui.state !== "generating") return;
    ui.draftPort = null;
    const finalText = String(m.text || "").trim();
    if (!finalText) {
      setRetry(() => generate());
      handleError("The model returned nothing. Try again.");
      return;
    }
    ui.raw = finalText;
    ui.draft = finalText;
    ui.stats = m.stats || null;
    ui.state = "done";
    ui.variants = [
      {
        text: finalText,
        warnings: [...(m.warnings || [])],
        stats: m.stats || null,
        provider: m.provider || "",
        model: m.model || "",
        fallback: Boolean(m.fallback),
      },
    ];
    ui.activeVariant = 0;
    clearRetry();
    if (m.provider) setBadge(m.provider, m.model, Boolean(m.fallback));
    diag.event("generate.done", {
      words: finalText.split(/\s+/).filter(Boolean).length,
      warnings: (m.warnings || []).length,
      provider: m.provider || "",
      fallback: Boolean(m.fallback),
    });
    diag.setSession({
      state: "done",
      lastAction: "generate",
      lastError: "",
    });
    showPreview(finalText);
    setWarn(m.warnings);
    setBusy(false);
    setStatus("Draft ready — review, then click Insert.");
    updateChips();
  }

  function handleError(message) {
    debug("error", message);
    ui.state = "error";
    ui.draftPort = null;
    ui.reportSymptom = "provider_error";
    diag.event("panel.error", { message: message || "unknown" });
    diag.setSession({
      state: "error",
      lastAction: "generate",
      lastError: message || "Something went wrong.",
    });
    setBusy(false);
    setStatus(message || "Something went wrong.", true);
    updateChips();
    if (ui.raw) {
      ui.draft = ui.raw;
      showPreview(ui.raw);
      setWarn([]);
      updateChips();
    }
  }

  function stopRequest() {
    if (ui.variantBusy) {
      closePort(ui.variantPort);
      ui.variantPort = null;
      ui.variantBusy = false;
      const finish = ui.variantFinish;
      ui.variantFinish = null;
      if (finish) finish({ aborted: true });
      clearRetry();
      setBusy(false);
      setStatus("Stopped. Options already written are kept.", false);
      updateChips();
      return;
    }
    if (ui.state === "generating") {
      closePort(ui.draftPort);
      ui.draftPort = null;
      clearTimeout(ui.waitTimer);
      ui.state = ui.raw ? "done" : "idle";
      setBusy(false);
      if (ui.raw) {
        ui.draft = ui.raw;
        showPreview(ui.raw);
        setStatus("Stopped. Partial draft ready — review, then click Insert.");
      } else {
        setStatus("Stopped.", false);
      }
      updateChips();
      return;
    }
    if (ui.state === "refining") {
      closePort(ui.refinePort);
      ui.refinePort = null;
      ui.state = "done";
      setBusy(false);
      setStatus("Stopped rewriting.", false);
      updateChips();
    }
  }

  function refine(action) {
    const source = ui.inserted?.text || ui.draft;
    if (!source || ui.dirty || ui.state !== "done") return;
    closePort(ui.refinePort);
    ui.refinePort = null;
    clearRetry();
    ui.state = "refining";
    setBusy(true);
    diag.event("refine.start", { action });
    diag.setSession({ state: "refining", lastAction: `refine_${action}`, lastError: "" });
    setStatus(
      action === "detailed"
        ? "Expanding draft…"
        : `Rewriting ${REFINE_LABEL[action]?.toLowerCase() || ""}…`
    );
    updateChips();

    const refinePayload = {
      draft: source,
      action,
      sessionId: ui.sessionId,
      context: {
        kind: ui.context.kind,
        subject: ui.context.subject,
        messages: ui.context.messages,
        intent: currentIntent(),
        draftSoFar: ui.context.draftSoFar,
        maxContextTokens: CFG.maxContextTokens,
        owner: ui.owner || {},
      },
    };

    let refineRaw = "";
    ui.refinePort = makePort(
      { type: "refine", payload: refinePayload },
      (m) => {
        if (m.t === "chunk") {
          if (ui.state !== "refining") return;
          refineRaw += m.v;
          schedulePreview(refineRaw);
        } else if (m.t === "meta") {
          setBadge(m.provider, m.model, m.fallback);
        } else if (m.t === "fallback") {
          if (ui.state === "refining") {
            setStatus(
              `${m.from || "Cloud"} unavailable — using ${m.to || m.provider || "local fallback"}…`
            );
          }
        } else if (m.t === "phase" && m.phase === "grounding") {
          if (ui.state === "refining") setStatus("Checking facts…");
        } else if (m.t === "done") {
          if (ui.state !== "refining") return;
          ui.refinePort = null;
          clearRetry();
          if (ui.dirty) {
            ui.state = "done";
            setBusy(false);
            setStatus("Draft changed; rewrite not applied.", true);
            updateChips();
            return;
          }
          const finalText = String(m.text || "").trim();
          if (!finalText) {
            ui.state = "done";
            setBusy(false);
            setRetry(() => refine(action));
            setStatus("The model returned nothing. Kept the current draft.", true);
            updateChips();
            return;
          }
          if (ui.inserted) {
            if (replaceInserted(finalText)) {
              ui.state = "done";
              setBusy(false);
              updateActiveVariant(finalText, m.warnings, m);
              setWarn(m.warnings);
              diag.event("refine.done", { action, words: finalText.split(/\s+/).filter(Boolean).length });
              diag.setSession({ state: "done", lastAction: `refine_${action}`, lastError: "" });
              setStatus(`Updated · ${(finalText.match(/\S+/g) || []).length} words`);
            } else {
              ui.state = "done";
              setBusy(false);
              ui.reportSymptom = "insert_failed";
              diag.event("refine.replace_failed", { action });
              diag.setSession({
                state: "done",
                lastAction: `refine_${action}`,
                lastError: "Couldn't replace the inserted draft.",
              });
              setStatus("Couldn't replace the draft. Use Copy.", true);
            }
            updateChips();
          } else {
            ui.draft = finalText;
            ui.raw = finalText;
            ui.state = "done";
            setBusy(false);
            updateActiveVariant(finalText, m.warnings, m);
            diag.event("refine.done", { action, words: finalText.split(/\s+/).filter(Boolean).length });
            diag.setSession({ state: "done", lastAction: `refine_${action}`, lastError: "" });
            showPreview(finalText);
            setWarn(m.warnings);
            setStatus("Updated — review, then click Insert.");
            updateChips();
          }
        } else if (m.t === "error") {
          ui.refinePort = null;
          ui.state = "done";
          setBusy(false);
          setRetry(() => refine(action));
          ui.reportSymptom = "provider_error";
          diag.event("refine.error", { action, message: m.message || "unknown" });
          diag.setSession({
            state: "done",
            lastAction: `refine_${action}`,
            lastError: m.message || "Rewrite failed.",
          });
          if (ui.inserted) {
            ui.raw = ui.inserted.text;
            ui.draft = ui.inserted.text;
            showPreview(ui.inserted.text);
          } else if (ui.draft) {
            ui.raw = ui.draft;
            showPreview(ui.draft);
          }
          setStatus(m.message, true);
          updateChips();
        }
      }
    );
  }

  function regenerate() {
    if (!ui.draft || ui.dirty || ui.state !== "done") return;
    if (ui.inserted && !removeInserted()) {
      setStatus("Couldn't remove the old draft; undo it manually first.", true);
      return;
    }
    ui.draft = "";
    ui.raw = "";
    ui.inserted = null;
    ui.variants = [];
    ui.activeVariant = 0;
    ui.state = "idle";
    chipsEl.hidden = true;
    variantsEl.hidden = true;
    generate();
  }

  function copyDraft() {
    const text = ui.draft || ui.raw;
    if (!text) return;
    navigator.clipboard?.writeText(text).then(
      () => setStatus("Copied to clipboard."),
      () => setStatus("Copy failed — select the preview and copy it.", true)
    );
  }

  // ---------- Open / close ----------

  function openPanel(editor) {
    if (!editor?.isConnected) return;
    if (ui.open && ui.target === editor) {
      intentEl.focus();
      placePanel();
      return;
    }
    if (ui.open) closePanel();

    ui.open = true;
    ui.target = editor;
    ui.sessionId = newSessionId();
    ui.state = "idle";
    ui.raw = "";
    ui.draft = "";
    ui.warnings = [];
    ui.stats = null;
    ui.inserted = null;
    ui.original = "";
    ui.dirty = false;
    ui.startDraft = "";
    ui.variants = [];
    ui.activeVariant = 0;
    ui.variantBusy = false;
    ui.variantPort = null;
    ui.variantFinish = null;
    ui.lastIntent = "";
    ui.subjectSuggestion = "";
    ui.subjectLoading = false;
    ui.retryAction = null;
    ui.previousFocus = document.activeElement;
    ui.reportSymptom = "manual_report";
    ui.subjectEl = findSubjectFor(editor);
    ui.owner = detectOwner(editor);
    try {
      ui.context = readContext(editor, ui.owner);
    } catch {
      ui.context = { kind: "new", subject: "", messages: [], draftSoFar: "", forward: false, source: "none" };
      ui.reportSymptom = "thread_not_detected";
      diag.event("context.error");
      setStatus("Couldn't read the thread; drafting from your instruction.", true);
    }
    ui.startDraft = ui.context.draftSoFar;
    bindSubjectInput();
    const detected = contextDiagnostics(editor, ui.context);
    diag.mergeDetection(detected);
    diag.setSession({
      state: "idle",
      editorKind:
        editor instanceof HTMLTextAreaElement ? "textarea" : "contenteditable",
      threadSource: ui.context.source || "none",
      messageCount: ui.context.messages?.length || 0,
      threadChars: (ui.context.messages || []).reduce(
        (total, msg) => total + String(msg.text || "").length,
        0
      ),
      draftSoFarChars: String(ui.startDraft || "").length,
      subjectFound: detected.subject.found,
      subjectBlank: detected.subject.blank,
      quoteBoundary: detected.thread.quoteBoundary,
      lastError: "",
      lastAction: "open",
    });
    diag.event("panel.open", {
      kind: ui.context.kind,
      source: ui.context.source,
      messages: ui.context.messages.length,
      draftChars: ui.context.draftSoFar.length,
    });

    debug("open context", {
      kind: ui.context.kind,
      source: ui.context.source,
      messages: ui.context.messages.length,
      draftChars: ui.context.draftSoFar.length,
    });

    panel.hidden = false;
    resultEl.hidden = true;
    chipsEl.hidden = true;
    variantsEl.hidden = true;
    subjectRowEl.hidden = true;
    warnEl.hidden = true;
    warnEl.textContent = "";
    previewEl.textContent = "";
    insertBtn.hidden = true;
    retryBtn.hidden = true;
    setBusy(false);
    intentEl.value = lastIntent.get(editor) || "";
    intentEl.style.height = "auto";
    intentEl.style.height = `${Math.min(96, intentEl.scrollHeight)}px`;
    setStatus("Checking setup…");
    placePanel();
    intentEl.focus();
    loadStatus();
    startWarmup();
  }

  function closePanel() {
    if (!ui.open) return;
    const editor = ui.target;
    const previous = ui.previousFocus;
    if (editor) lastIntent.set(editor, intentEl.value.trim());
    closeAllPorts();
    clearTimeout(ui.waitTimer);
    ui.waitTimer = null;
    ui.open = false;
    ui.target = null;
    ui.subjectEl = null;
    ui.context = null;
    ui.sessionId = "";
    ui.state = "idle";
    ui.raw = "";
    ui.draft = "";
    ui.inserted = null;
    ui.original = "";
    ui.dirty = false;
    ui.variants = [];
    ui.activeVariant = 0;
    ui.variantBusy = false;
    ui.variantPort = null;
    ui.variantFinish = null;
    ui.subjectSuggestion = "";
    ui.subjectLoading = false;
    ui.retryAction = null;
    ui.previousFocus = null;
    ui.reportSymptom = "manual_report";
    diag.event("panel.close");
    diag.setSession({ state: "idle", lastAction: "close" });
    if (variantsEl) variantsEl.hidden = true;
    if (subjectRowEl) subjectRowEl.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    panel.hidden = true;
    let restored = false;
    if (
      previous &&
      previous.isConnected &&
      previous !== document.body &&
      typeof previous.focus === "function" &&
      !previous.closest?.("[data-cc3-host]")
    ) {
      try {
        previous.focus();
        restored = document.activeElement === previous;
      } catch {
        restored = false;
      }
    }
    if (!restored && editor?.isConnected && isVisible(editor)) {
      try {
        editor.focus();
      } catch {
        /* ignore */
      }
    }
  }

  function placePanel() {
    if (!ui.open || !panel || panel.hidden) return;
    const entry = ui.target ? buttons.get(ui.target) : null;
    let anchor = entry?.button?.getBoundingClientRect();
    if (!anchor || (!anchor.width && !anchor.height)) {
      anchor = ui.target?.getBoundingClientRect();
    }
    if (!anchor) return;
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const editorRect = ui.target?.getBoundingClientRect();
    const right = editorRect?.right || anchor.right;
    let left = clamp(right - w, 8, innerWidth - w - 8);
    let top;
    if (editorRect && editorRect.top - h - 8 >= 8) {
      top = editorRect.top - h - 8;
    } else if (editorRect && editorRect.bottom + h + 8 <= innerHeight - 8) {
      top = editorRect.bottom + 8;
    } else {
      top = anchor.top - h - 8;
      if (top < 8) top = anchor.bottom + 8;
      if (top + h > innerHeight - 8) top = Math.max(8, innerHeight - h - 8);
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  // ---------- Scanning / lifecycle ----------

  function scan() {
    if (ui.open && ui.target && !ui.target.isConnected) closePanel();
    if (!panelHost || !panelHost.isConnected) {
      if (panelHost) mountPanel();
    }
    const found = findComposes();
    if (found.length) {
      lastCompose = found[0];
      if (noticeHost) hideNotice();
    }
    if (found.length !== lastCount) {
      lastCount = found.length;
      diag.event("scan", {
        composeCount: found.length,
        candidates: lastCandidateReport.length,
      });
      if (!found.length) {
        diag.mergeDetection({
          notes: ["No compose candidate met the adapter threshold."],
        });
      }
      debug("compose boxes", found.length);
    }
    const qualified = new Set(found);
    for (const editor of found) {
      if (!buttons.has(editor)) makeButton(editor);
    }
    for (const editor of Array.from(buttons.keys())) {
      if (!editor.isConnected || !qualified.has(editor)) {
        removeButton(editor);
        continue;
      }
      positionButton(editor, buttons.get(editor));
    }
    if (ui.open) {
      if (ui.target && !qualified.has(ui.target)) {
        closePanel();
      } else {
        bindSubjectInput();
        placePanel();
      }
    }
  }

  let scanTimer = null;
  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 180);
  }

  let positionRaf = 0;
  function schedulePosition() {
    if (positionRaf) return;
    positionRaf = requestAnimationFrame(() => {
      positionRaf = 0;
      for (const [editor, entry] of buttons) {
        if (!editor.isConnected) {
          removeButton(editor);
          continue;
        }
        positionButton(editor, entry);
      }
      if (ui.open) placePanel();
    });
  }

  // Track user edits after insertion.
  document.addEventListener(
    "input",
    (e) => {
      if (!ui.open || !ui.target) return;
      if (e.target !== ui.target && !ui.target.contains?.(e.target)) return;
      if (ui.inserting || Date.now() < ui.suppressInputUntil) return;
      if (ui.state === "done" && ui.inserted) {
        ui.dirty = true;
        updateChips();
        if (statusEl.textContent.startsWith("Inserted")) {
          setStatus("Edited — Copy is available; Undo is disabled.");
        }
      }
    },
    true
  );

  function reopen() {
    scan();
    const composes = findComposes();
    if (!composes.length) {
      diag.mergeDetection({
        notes: ["No compose candidate met the adapter threshold."],
      });
      diag.event("notice.reopen_no_compose");
      showNotice(NOTICE_TEXT);
      return;
    }
    lastCompose = composes[0];
    const existing = ui.open && ui.target?.isConnected ? ui.target : null;
    openPanel(existing || composes[0]);
  }

  function boot() {
    mountPanel();
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("resize", schedulePosition);
    document.addEventListener("scroll", schedulePosition, true);
    window.addEventListener("focus", () => {
      schedulePosition();
      if (ui.open) loadStatus();
    });
    setInterval(schedulePosition, 1000);
    scan();
    const composes = findComposes();
    if (!composes.length) {
      diag.mergeDetection({
        notes: ["No compose candidate met the adapter threshold."],
      });
      diag.event("boot.no_compose", {
        candidates: lastCandidateReport.length,
      });
      showNotice(NOTICE_TEXT);
    } else {
      lastCompose = composes[0];
      diag.event("boot.compose_found", { count: composes.length });
      openPanel(composes[0]);
    }
  }

  window.__cc3Generic = { reopen };
  boot();
})();
