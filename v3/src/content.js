(() => {
  "use strict";

  const CFG = {
    maxContextTokens: 8000,
    maxQuoteChars: 32000,
    debug: /(?:[?&#])cc2-debug(?:[=&]|$)/.test(location.href),
  };

  const S = {
    BODY: 'div[role="textbox"][g_editable="true"]',
    BODY_FALLBACK:
      'div[role="textbox"][aria-label*="Message Body" i], div[contenteditable="true"][role="textbox"]',
    QUOTE: ".gmail_quote, blockquote.gmail_quote",
    SIGNATURE: ".gmail_signature",
    SUBJECT: 'input[name="subjectbox"]',
    SEND:
      '[role="button"][data-tooltip*="Send" i], [role="button"][aria-label*="Send" i]',
  };

  const CHROME_RELOAD = "The extension was reloaded. Refresh this Gmail tab.";
  const REFINE_LABEL = { shorter: "Shorter", detailed: "Detailed", formal: "Formal", warmer: "Warmer" };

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

  // Clean up hosts left by a previous extension load.
  document.querySelectorAll("[data-cc2-host]").forEach((n) => n.remove());

  const pageDiag = globalThis.__cc3PageDiag || null;
  const noopDiag = {
    event() {},
    setDetection() {},
    mergeDetection() {},
    setSession() {},
    snapshot() {
      return { adapter: "gmail", profile: "gmail", detection: {}, session: {}, trace: [] };
    },
  };
  const diag =
    pageDiag?.createSession?.({ adapter: "gmail", profile: "gmail" }) || noopDiag;
  window.__cc3Diag = diag;

  const buttons = new Map(); // body -> {host, root, button}
  const lastIntent = new WeakMap();
  const expandedComposes = new WeakSet();
  let lastBodyCount = -1;

  const debug = (...args) => {
    if (CFG.debug) console.debug("[cc2]", ...args);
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
    composeRoot: null,
    context: null,
    sessionId: "",
    state: "idle", // idle | generating | done | refining | error
    raw: "",
    draft: "",
    warnings: [],
    stats: null,
    draftPort: null,
    warmupPort: null,
    refinePort: null,
    inserted: null, // { range, text }
    dirty: false,
    startDraft: "",
    startBody: null,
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
    return `cc2-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function getComposeRoot(body) {
    const dialog = body.closest('div[role="dialog"]');
    if (dialog) return dialog;
    let el = body;
    for (let i = 0; i < 12 && el.parentElement; i += 1) el = el.parentElement;
    return el;
  }

  function getQuote(body) {
    return body.querySelector(S.QUOTE);
  }

  function getSignature(body) {
    return body.querySelector(S.SIGNATURE);
  }

  function getSubject(composeRoot) {
    const input = composeRoot?.querySelector(S.SUBJECT);
    return String(input?.value || "").trim();
  }

  function isForwardSubject(subject) {
    return /^\s*fwd?\s*:/i.test(subject || "");
  }

  function isForwardCompose(body) {
    const root = getComposeRoot(body);
    return isForwardSubject(getSubject(root));
  }

  function rangeBeforeBodyEnd(body, quote, signature) {
    const r = document.createRange();
    r.selectNodeContents(body);
    const stop = quote || signature;
    if (stop && body.contains(stop)) r.setEndBefore(stop);
    r.collapse(false);
    return r;
  }

  function getDraftSoFar(body, quote = getQuote(body), signature = getSignature(body)) {
    const r = document.createRange();
    r.selectNodeContents(body);
    let stop = null;
    if (quote && signature) {
      stop = quote.compareDocumentPosition(signature) & Node.DOCUMENT_POSITION_FOLLOWING ? quote : signature;
    } else {
      stop = quote || signature;
    }
    if (stop && body.contains(stop)) r.setEndBefore(stop);
    return normalizeText(r.toString());
  }

  function truncateQuote(text) {
    if (text.length <= CFG.maxQuoteChars) return text;
    return `${text.slice(0, CFG.maxQuoteChars)}\n[... older messages truncated ...]`;
  }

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

  function parseIdentity(value) {
    const raw = cleanIdentityText(value);
    const google = raw.match(/Google Account:\s*(.*?)\s*\(([^)]+)\)/i);
    if (google) {
      return {
        name: cleanIdentityText(google[1]),
        email: cleanIdentityText(google[2]).toLowerCase(),
      };
    }
    const email = extractEmail(raw);
    if (email) {
      const without = raw
        .replace(/<[^>]*>/g, " ")
        .replace(email, " ")
        .replace(/^from:\s*/i, "")
        .replace(/[(),]/g, " ");
      return { name: cleanIdentityText(without), email };
    }
    return { name: "", email: "" };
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

  function detectOwner(body) {
    let owner = { name: "", email: "" };
    for (const sel of [
      '[aria-label*="Google Account" i]',
      'header [data-email]',
      '[role="banner"] [data-email]',
    ]) {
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
        const parsed = parseIdentity(text);
        owner = {
          name: owner.name || parsed.name,
          email: owner.email || parsed.email,
        };
        if (owner.email) break;
      }
      if (owner.email) break;
    }
    if (!owner.name && body) {
      const sig = getSignature(body);
      const sigText = sig?.innerText || sig?.textContent || "";
      owner.name = signatureOwnerName(sigText);
      const email = extractEmail(sigText);
      if (!owner.email && email) owner.email = email;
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

  function parseQuoteHeader(header) {
    const raw = String(header || "");
    const angle = raw.match(
      /On [^\n]*? ([^<>\n]+?)\s*<([^>\s]+@[^>\s]+)>\s*wrote:/i
    );
    if (angle) {
      return {
        from: cleanHeaderSender(angle[1]) || cleanIdentityText(angle[1]) || "Latest message",
        email: angle[2].toLowerCase(),
      };
    }
    const plain = raw.match(/On ([^\n]+?)\s+wrote:/i);
    if (plain) {
      const before = cleanIdentityText(plain[1]);
      const email = extractEmail(before);
      const from = cleanHeaderSender(before) || email || "Latest message";
      return { from, email };
    }
    return { from: "Latest message", email: "" };
  }

  function splitQuote(text, owner = {}) {
    const m = text.match(/\nOn [^\n]{10,400} wrote:\s*\n/i);
    if (m && m.index > 20) {
      const latest = text.slice(0, m.index).trim();
      if (latest.length >= 20) {
        const header = text.slice(m.index, m.index + 400);
        const parsed = parseQuoteHeader(header);
        const older = text.slice(m.index).trim();
        return [
          { from: "Earlier thread", date: "", text: older },
          {
            from: parsed.from,
            date: "",
            text: latest,
            self: isSelfSender(parsed.from, parsed.email, owner),
          },
        ];
      }
    }
    const parsed = parseQuoteHeader(text);
    const latestSelf = isSelfSender(parsed.from, parsed.email, owner);
    return [
      {
        from: "Quoted thread (newest first)",
        date: "",
        text,
        ...(latestSelf ? { latestSelf: true } : {}),
      },
    ];
  }

  function truncateConversation(text) {
    const maxChars = CFG.maxContextTokens * 4;
    if (text.length <= maxChars) return text;
    return `[... earlier messages truncated ...]\n${text.slice(-maxChars)}`;
  }

  function getConversationText() {
    const main = document.querySelector('div[role="main"]');
    if (!main) return "";
    const clone = main.cloneNode(true);
    clone
      .querySelectorAll(
        '[role="dialog"], [role="navigation"], [role="button"], script, style, input, textarea, select'
      )
      .forEach((n) => n.remove());
    const visible = normalizeText(clone.innerText || "");
    const all = normalizeText(clone.textContent || "");
    return visible.length >= 200 ? visible : all;
  }

  function readContext(body, owner = detectOwner(body)) {
    const composeRoot = getComposeRoot(body);
    const subject = getSubject(composeRoot);
    const quote = getQuote(body);
    const quoteText = quote ? normalizeText(quote.innerText || quote.textContent || "") : "";
    const text = quoteText ? truncateQuote(quoteText) : "";

    const quoteMessages = text ? splitQuote(text, owner) : [];
    let messages = quoteMessages;
    let source = text ? "quote" : "none";

    // Gmail often trims the quote to the latest message. When the quote is
    // short, prefer the visible conversation behind the compose so older
    // names, dates and decisions are available to the model. Keep the latest
    // author flag from the structured quote so self-sent follow-ups stay clear.
    if (quote && text.length < 1500) {
      const conversation = getConversationText();
      if (conversation.length > text.length + 500) {
        const quoteLatest = quoteMessages[quoteMessages.length - 1];
        const latestSelf = Boolean(quoteLatest?.self || quoteLatest?.latestSelf);
        messages = [
          {
            from: "Visible conversation (oldest first)",
            date: "",
            text: truncateConversation(conversation),
            ...(latestSelf ? { latestSelf: true } : {}),
          },
        ];
        source = "conversation";
      }
    }

    return {
      kind: quote ? "reply" : "new",
      subject,
      messages,
      draftSoFar: getDraftSoFar(body, quote, getSignature(body)),
      forward: isForwardSubject(subject),
      source,
    };
  }

  function getSendButton(composeRoot) {
    return composeRoot?.querySelector(S.SEND) || document.querySelector(S.SEND);
  }

  function signatureName(body) {
    const sig = getSignature(body);
    if (!sig) return "";
    const text = normalizeText(sig.innerText || sig.textContent || "");
    return text.split("\n").map((s) => s.trim()).find(Boolean) || "";
  }

  function stripSignature(text, body) {
    const name = signatureName(body);
    if (!name || name.length < 2) return text;
    const lines = String(text || "").split("\n");
    let i = lines.length - 1;
    while (i >= 0 && !lines[i].trim()) i -= 1;
    if (i >= 0 && lines[i].trim() === name) {
      lines.splice(i, 1);
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      return lines.join("\n").trim();
    }
    return text;
  }

  // ---------- Ports ----------

  function makePort(message, onMessage, terminal = ["done", "error"]) {
    let port;
    try {
      port = chrome.runtime.connect({ name: "gmail-copilot" });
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
      finish({ error: "Stopped." });
    }
  }

  // ---------- Button ----------

  function makeButton(body) {
    const host = document.createElement("div");
    host.dataset.cc2Host = "button";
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
      openPanel(body);
    });
    document.documentElement.appendChild(host);
    const entry = { host, root, button };
    buttons.set(body, entry);
    positionButton(body, entry);
    return entry;
  }

  function removeButton(body) {
    const entry = buttons.get(body);
    if (!entry) return;
    entry.host.remove();
    buttons.delete(body);
    if (ui.target === body) closePanel();
  }

  function positionButton(body, entry) {
    if (!body.isConnected) {
      entry.host.hidden = true;
      return;
    }
    const rect = body.getBoundingClientRect();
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
    panelHost.dataset.cc2Host = "panel";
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
        if (ui.state === "generating" || ui.state === "refining") return;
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
    const nearBottom = previewEl.scrollTop + previewEl.clientHeight >= previewEl.scrollHeight - 24;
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
    return ui.composeRoot?.querySelector(S.SUBJECT) || null;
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

  function requestSubject() {
    if (ui.subjectLoading) return;
    if (!configured) {
      setStatus("Set up Compose Copilot first.", true);
      openOptions();
      return;
    }
    const input = getSubjectInput();
    if (!input || String(input.value || "").trim()) return;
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

  function insertSubjectSuggestion() {
    const input = getSubjectInput();
    if (!input || !ui.subjectSuggestion) return;
    input.value = ui.subjectSuggestion;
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
              const variantText = stripSignature(String(m.text || ""), ui.target).trim();
              if (!variantText) {
                finish({ error: "The model returned nothing. Try again." });
                return;
              }
              finish({
                variant: {
                  text: variantText,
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

  function buildPageReport(source, symptom) {
    if (!pageDiag?.buildReport) return null;
    return pageDiag.buildReport({
      source,
      symptom,
      adapter: "gmail",
      profile: "gmail",
      sessionSnapshot: diag.snapshot(),
      pageRoots: pageDiag.rootsFor?.(ui.composeRoot || ui.target),
    });
  }

  async function openReport(symptom = "manual_report") {
    const report = buildPageReport("panel", symptom);
    const res = pageDiag?.sendReportToBackground
      ? await pageDiag.sendReportToBackground(report)
      : {
          ok: false,
          error: "Reporting is unavailable. Reload the extension and try again.",
        };
    if (res?.ok) {
      setStatus(
        res.mode === "report"
          ? "Opening report page…"
          : "Opening GitHub issue draft…"
      );
    } else {
      setStatus(res?.error || "Could not open the report.", true);
    }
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

  // ---------- Open / close ----------

  function openPanel(body) {
    if (!body?.isConnected) return;
    if (isForwardCompose(body)) {
      setStatus("Reply drafting only.", true);
      return;
    }
    if (ui.open && ui.target === body) {
      intentEl.focus();
      placePanel();
      return;
    }
    if (ui.open) closePanel();

    ui.open = true;
    ui.target = body;
    ui.composeRoot = getComposeRoot(body);
    ui.sessionId = newSessionId();
    ui.state = "idle";
    ui.raw = "";
    ui.draft = "";
    ui.warnings = [];
    ui.stats = null;
    ui.inserted = null;
    ui.dirty = false;
    ui.startDraft = "";
    ui.startBody = null;
    ui.variants = [];
    ui.activeVariant = 0;
    ui.variantBusy = false;
    ui.variantPort = null;
    ui.variantFinish = null;
    ui.lastIntent = "";
    ui.subjectSuggestion = "";
    ui.subjectLoading = false;
    ui.retryAction = null;
    ui.reportSymptom = "manual_report";
    ui.previousFocus = document.activeElement;
    ui.owner = detectOwner(body);
    try {
      ui.context = readContext(body, ui.owner);
    } catch {
      ui.context = { kind: "new", subject: "", messages: [], draftSoFar: "", forward: false };
      ui.reportSymptom = "thread_not_detected";
      diag.event("context.error");
      setStatus("Couldn't read the thread; drafting from your instruction.", true);
    }
    const subjInput = getSubjectInput();
    const detected = {
      composeRootMatched: pageDiag?.describeElement?.(getComposeRoot(body)) || "",
      subject: {
        found: Boolean(subjInput),
        blank: Boolean(subjInput && !String(subjInput.value || "").trim()),
        selector: subjInput ? 'input[name="subjectbox"]' : "",
      },
      sendButtonFound: Boolean(getSendButton(ui.composeRoot)),
      thread: {
        source: ui.context.source || "none",
        messageCount: ui.context.messages?.length || 0,
        chars: (ui.context.messages || []).reduce(
          (total, msg) => total + String(msg.text || "").length,
          0
        ),
        draftSoFarChars: String(ui.context.draftSoFar || "").length,
        quoteBoundary: getQuote(body)
          ? "quote"
          : getSignature(body)
            ? "signature"
            : "none",
      },
    };
    diag.mergeDetection(detected);
    diag.setSession({
      state: "idle",
      editorKind: "contenteditable",
      threadSource: ui.context.source || "none",
      messageCount: detected.thread.messageCount,
      threadChars: detected.thread.chars,
      draftSoFarChars: detected.thread.draftSoFarChars,
      subjectFound: detected.subject.found,
      subjectBlank: detected.subject.blank,
      quoteBoundary: detected.thread.quoteBoundary,
      lastAction: "open",
      lastError: "",
    });
    diag.event("panel.open", {
      kind: ui.context.kind,
      source: ui.context.source,
      messages: ui.context.messages.length,
      draftChars: ui.context.draftSoFar.length,
    });
    if (subjInput && !subjInput.dataset.cc2SubjectBound) {
      subjInput.dataset.cc2SubjectBound = "1";
      subjInput.addEventListener("input", () => {
        if (!ui.open) return;
        if (String(subjInput.value || "").trim()) ui.subjectSuggestion = "";
        renderSubjectRow();
        updateChips();
      });
    }

    debug("open context", {
      kind: ui.context.kind,
      source: ui.context.source,
      messages: ui.context.messages.length,
      quoteChars: ui.context.messages.reduce((n, m) => n + m.text.length, 0),
      draftChars: ui.context.draftSoFar.length,
      forward: ui.context.forward,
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
    intentEl.value = lastIntent.get(body) || "";
    intentEl.style.height = "auto";
    intentEl.style.height = `${Math.min(96, intentEl.scrollHeight)}px`;
    setStatus("Checking setup…");
    placePanel();
    intentEl.focus();

    loadStatus();
    startContextWork(body);
  }

  function closePanel() {
    if (!ui.open) return;
    const body = ui.target;
    const previous = ui.previousFocus;
    if (body) lastIntent.set(body, intentEl.value.trim());
    closeAllPorts();
    clearTimeout(ui.waitTimer);
    ui.waitTimer = null;
    ui.open = false;
    ui.target = null;
    ui.composeRoot = null;
    ui.context = null;
    ui.sessionId = "";
    ui.state = "idle";
    ui.raw = "";
    ui.draft = "";
    ui.inserted = null;
    ui.dirty = false;
    ui.startBody = null;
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
    if (previous && previous.isConnected && typeof previous.focus === "function") {
      try {
        previous.focus();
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
    const compose = ui.composeRoot?.getBoundingClientRect();
    if (!anchor && !compose) return;
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const right = compose?.right || anchor.right;
    let left = clamp(right - w, 8, innerWidth - w - 8);
    let top;
    if (compose && compose.top - h - 8 >= 8) {
      top = compose.top - h - 8;
    } else if (compose && compose.bottom + h + 8 <= innerHeight - 8) {
      top = compose.bottom + 8;
    } else {
      top = (anchor?.top ?? compose?.top ?? 0) - h - 8;
      if (top < 8) top = (anchor?.bottom ?? compose?.bottom ?? 0) + 8;
      if (top + h > innerHeight - 8) top = Math.max(8, innerHeight - h - 8);
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  // ---------- Context work / warm-up ----------

  function findTrimmedToggle(body) {
    const root = getComposeRoot(body);
    return root?.querySelector(
      '[role="button"][aria-label*="trimmed" i], [aria-label*="trimmed" i]'
    );
  }

  function startContextWork(body) {
    const toggle = findTrimmedToggle(body);
    if (toggle && !expandedComposes.has(body)) {
      expandedComposes.add(body);
      setStatus("Reading thread…");
      try {
        toggle.click();
      } catch {
        /* expansion is optional */
      }
      setTimeout(() => {
        if (!ui.open || ui.target !== body) return;
        try {
          ui.context = readContext(body);
        } catch {
          /* keep the existing context */
        }
        if (ui.state === "idle") {
          setStatus(
            !configured
              ? "Set up Compose Copilot to start."
              : ui.context.messages.length
                ? "Thread ready. One line, then Enter."
                : "No thread — writing from your instruction.",
            !configured
          );
        }
        intentEl.focus();
        if (ui.state === "idle") startWarmup();
      }, 350);
      return;
    }
    startWarmup();
  }

  function currentIntent() {
    return intentEl ? intentEl.value.trim() : "";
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

  // ---------- Generate ----------

  function payloadForDraft(intent) {
    return {
      kind: ui.context.kind,
      subject: ui.context.subject,
      messages: ui.context.messages,
      intent,
      draftSoFar: ui.context.draftSoFar,
      maxContextTokens: CFG.maxContextTokens,
      sessionId: ui.sessionId,
      owner: ui.owner || {},
    };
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
    ui.dirty = false;
    ui.variants = [];
    ui.activeVariant = 0;
    ui.subjectSuggestion = "";
    ui.lastIntent = intent;
    ui.startDraft = getDraftSoFar(ui.target);
    ui.startBody = ui.target;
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
      draftSoFarChars: ui.startDraft.length,
      lastError: "",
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
            setStatus(`${m.from || "Cloud"} unavailable — using ${m.to || m.provider || "local fallback"}…`);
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
    const finalText = stripSignature(m.text, ui.target);
    const finalWords = (finalText.match(/\S+/g) || []).length;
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
      words: finalWords,
      warnings: (m.warnings || []).length,
      provider: m.provider || "",
      fallback: Boolean(m.fallback),
    });
    diag.setSession({ state: "done", lastAction: "generate", lastError: "" });
    showPreview(finalText);
    setWarn(m.warnings);
    setBusy(false);

    debug("done", {
      words: finalWords,
      warnings: m.warnings?.length || 0,
      ttftMs: m.ttftMs,
      totalMs: m.totalMs,
      groundMs: m.groundMs,
      grounded: m.grounded,
      tokPerSec: m.stats?.tokPerSec,
    });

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

  function statsSuffix() {
    if (!CFG.debug || !ui.stats?.tokPerSec) return "";
    return ` · ${ui.stats.tokPerSec.toFixed(0)} tok/s`;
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

  // ---------- Insertion ----------

  function canAutoInsert() {
    const body = ui.startBody;
    if (!ui.open || !body?.isConnected || body !== ui.target) return false;
    if (ui.dirty) return false;
    return getDraftSoFar(body) === ui.startDraft;
  }

  function draftStopNode(body, quote, signature) {
    if (quote && signature) {
      return quote.compareDocumentPosition(signature) & Node.DOCUMENT_POSITION_FOLLOWING
        ? quote
        : signature;
    }
    return quote || signature;
  }

  /**
   * Place the caret at the end of the last real text node before the quote or
   * signature. This avoids inserting inside Gmail's signature block when the
   * signature sits between the user's text and the quote.
   */
  function endOfDraftRange(body, stop) {
    const region = document.createRange();
    region.selectNodeContents(body);
    if (stop) region.setEndBefore(stop);
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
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

  function getInsertRange(body) {
    const quote = getQuote(body);
    const signature = getSignature(body);
    const stop = draftStopNode(body, quote, signature);
    const sel = getSelection();
    // In a reply (or any body with a signature), ignore the live selection:
    // it can sit in the quote or the signature block. The draft belongs at the
    // end of the user's text, before the signature/quote.
    if (!quote && !signature && sel?.rangeCount) {
      const r = sel.getRangeAt(0);
      const node = r.commonAncestorContainer;
      const inBody = node === body || body.contains(node);
      if (inBody) return r.cloneRange();
    }

    const draft = getDraftSoFar(body, quote, signature);
    if (draft && stop) {
      const r = endOfDraftRange(body, stop);
      if (r) return r;
    }
    if (draft && !stop) {
      const r = endOfDraftRange(body, null);
      if (r) return r;
    }
    if (quote || signature) {
      const r = document.createRange();
      r.selectNodeContents(body);
      r.collapse(true);
      return r;
    }
    const r = document.createRange();
    r.selectNodeContents(body);
    r.collapse(false);
    return r;
  }

  function insertLines(text) {
    const lines = String(text).split("\n");
    let any = false;
    for (let i = 0; i < lines.length; i += 1) {
      if (i) {
        document.execCommand("insertParagraph", false, null);
        any = true;
      }
      if (lines[i]) {
        const ok = document.execCommand("insertText", false, lines[i]);
        any = any || ok;
      }
    }
    return any;
  }

  function insertDraft(text, auto) {
    if (!ui.open || !ui.target?.isConnected) return false;
    const body = ui.target;
    if (!text) return false;
    diag.event("insert.attempt");
    diag.setSession({ insertAttempted: true, lastAction: "insert" });
    const range = getInsertRange(body);
    if (!range) {
      ui.reportSymptom = "insert_failed";
      diag.event("insert.failed", { reason: "range_missing" });
      diag.setSession({
        insertSucceeded: false,
        lastError: "Could not find a safe insertion point.",
      });
      return false;
    }

    const hadDraft = Boolean(getDraftSoFar(body));
    const replacingSelection = !range.collapsed;

    body.focus();
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    const track = range.cloneRange();
    track.collapse(true);

    ui.inserting = true;
    ui.suppressInputUntil = Date.now() + 300;
    let ok = false;
    try {
      if (hadDraft && !replacingSelection) {
        document.execCommand("insertParagraph", false, null);
      }
      ok = insertLines(text);
    } finally {
      ui.inserting = false;
    }

    if (!ok) {
      try {
        range.insertNode(document.createTextNode(text));
        body.dispatchEvent(
          new InputEvent("input", { bubbles: true, inputType: "insertText", data: text })
        );
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok) {
      ui.reportSymptom = "insert_failed";
      diag.event("insert.failed", { reason: "editor_unchanged" });
      diag.setSession({
        insertSucceeded: false,
        lastError: "The editor did not accept the inserted draft.",
      });
      return false;
    }

    const afterSel = getSelection();
    if (afterSel?.rangeCount) {
      const end = afterSel.getRangeAt(0);
      try {
        track.setEnd(end.startContainer, end.startOffset);
      } catch {
        /* keep collapsed track */
      }
    }

    ui.inserted = { range: track, text };
    ui.draft = text;
    ui.raw = text;
    ui.state = "done";
    ui.dirty = false;
    ui.reportSymptom = "manual_report";
    diag.event("insert.done", { chars: text.length });
    diag.setSession({
      insertAttempted: true,
      insertSucceeded: true,
      insertMethod: "execCommand",
      lastError: "",
    });
    showPreview(text);
    insertBtn.hidden = true;
    updateChips();
    setStatus(`Inserted · ${(text.match(/\S+/g) || []).length} words${statsSuffix()}${auto ? "" : ""}`);
    body.focus();

    const send = getSendButton(ui.composeRoot);
    if (send && send.getAttribute("aria-disabled") === "true") {
      setWarn([...ui.warnings, "Send still looks disabled; click the body once before sending."]);
    }
    return true;
  }

  function removeInserted() {
    if (!ui.inserted) return false;
    const body = ui.target;
    if (!body?.isConnected) return false;
    const { range } = ui.inserted;
    const start = normalizeText(ui.startDraft || "");
    const current = () => normalizeText(getDraftSoFar(body));
    body.focus();
    if (current() === start) {
      ui.inserted = null;
      return true;
    }
    // Native undo normally removes the inserted draft. After an expansion it
    // first reverts the replacement, so allow one more undo to get back to the
    // body's starting state.
    for (let i = 0; i < 2; i += 1) {
      try {
        document.execCommand("undo");
      } catch {
        break;
      }
      if (current() === start) {
        ui.inserted = null;
        return true;
      }
    }
    try {
      if (!range.startContainer?.isConnected || !range.endContainer?.isConnected) return false;
      range.deleteContents();
      body.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" })
      );
      if (current() === start) {
        ui.inserted = null;
        return true;
      }
    } catch {
      /* fall through */
    }
    return false;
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
      ui.inserted = null;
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
      action === "detailed" ? "Expanding draft…" : `Rewriting ${REFINE_LABEL[action]?.toLowerCase() || ""}…`
    );
    updateChips();

    const refinePayload = {
      draft: source,
      action,
      sessionId: ui.sessionId,
    };
    if (action === "detailed") {
      refinePayload.context = {
        kind: ui.context.kind,
        subject: ui.context.subject,
        messages: ui.context.messages,
        intent: currentIntent(),
        draftSoFar: ui.context.draftSoFar,
        maxContextTokens: CFG.maxContextTokens,
        owner: ui.owner || {},
      };
    }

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
            setStatus(`${m.from || "Cloud"} unavailable — using ${m.to || m.provider || "local fallback"}…`);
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
          const finalText = stripSignature(m.text, ui.target);
          const finalWords = (finalText.match(/\S+/g) || []).length;
          clearRetry();
          if (ui.inserted) {
            if (replaceInserted(finalText)) {
              ui.state = "done";
              setBusy(false);
              updateActiveVariant(finalText, m.warnings, m);
              diag.event("refine.done", { action, words: finalWords });
              diag.setSession({ state: "done", lastAction: `refine_${action}`, lastError: "" });
              setWarn(m.warnings);
              setStatus(`Updated · ${finalWords} words${statsSuffix()}`);
              updateChips();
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
              updateChips();
            }
          } else {
            ui.draft = finalText;
            ui.raw = finalText;
            ui.state = "done";
            setBusy(false);
            updateActiveVariant(finalText, m.warnings, m);
            diag.event("refine.done", { action, words: finalWords });
            diag.setSession({ state: "done", lastAction: `refine_${action}`, lastError: "" });
            showPreview(finalText);
            setWarn(m.warnings);
            setStatus(`Updated · review, then click Insert.`);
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

  function replaceInserted(text) {
    if (!ui.inserted || !ui.target?.isConnected) return false;
    const { range } = ui.inserted;
    if (!range.startContainer?.isConnected || !range.endContainer?.isConnected) return false;
    const body = ui.target;
    body.focus();
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    const track = range.cloneRange();
    track.collapse(true);
    ui.inserting = true;
    ui.suppressInputUntil = Date.now() + 300;
    let ok = false;
    try {
      ok = insertLines(text);
    } finally {
      ui.inserting = false;
    }
    if (!ok) return false;
    const after = getSelection();
    if (after?.rangeCount) {
      const end = after.getRangeAt(0);
      try {
        track.setEnd(end.startContainer, end.startOffset);
      } catch {
        /* ignore */
      }
    }
    ui.inserted = { range: track, text };
    ui.draft = text;
    ui.raw = text;
    ui.dirty = false;
    showPreview(text);
    body.focus();
    return true;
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
    ui.state = "idle";
    chipsEl.hidden = true;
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

  // ---------- Body input tracking ----------

  document.addEventListener(
    "input",
    (e) => {
      if (!ui.open || !ui.target) return;
      if (e.target !== ui.target && !ui.target.contains(e.target)) return;
      if (ui.inserting || Date.now() < ui.suppressInputUntil) return;
      if (ui.state === "done" && ui.inserted) {
        ui.dirty = true;
        updateChips();
        if (statusEl.textContent.startsWith("Inserted")) {
          setStatus("Edited — Copy is available; Undo is disabled.", false);
        }
      }
    },
    true
  );

  // ---------- Detection / positioning ----------

  function scan() {
    let bodies = Array.from(document.querySelectorAll(S.BODY));
    if (!bodies.length) bodies = Array.from(document.querySelectorAll(S.BODY_FALLBACK));
    if (bodies.length !== lastBodyCount) {
      lastBodyCount = bodies.length;
      debug("compose bodies", bodies.length);
    }

    for (const body of bodies) {
      if (isForwardCompose(body)) {
        removeButton(body);
        continue;
      }
      if (!buttons.has(body)) makeButton(body);
    }

    for (const body of Array.from(buttons.keys())) {
      if (!body.isConnected || isForwardCompose(body)) {
        removeButton(body);
        continue;
      }
      positionButton(body, buttons.get(body));
    }

    if (ui.open && ui.target && (!ui.target.isConnected || isForwardCompose(ui.target))) {
      closePanel();
    }
    if (ui.open) placePanel();
  }

  let scanTimer = null;
  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 150);
  }

  let positionRaf = 0;
  function schedulePosition() {
    if (positionRaf) return;
    positionRaf = requestAnimationFrame(() => {
      positionRaf = 0;
      for (const [body, entry] of buttons) {
        if (!body.isConnected) {
          removeButton(body);
          continue;
        }
        positionButton(body, entry);
      }
      if (ui.open) placePanel();
    });
  }

  // ---------- Boot ----------

  if (!panelHost) {
    mountPanel();
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedulePosition);
    document.addEventListener("scroll", schedulePosition, true);
    window.addEventListener("focus", () => {
      schedulePosition();
      if (ui.open) loadStatus();
    });
    setInterval(schedulePosition, 1000);
    scan();
    scheduleScan();
  }
})();
