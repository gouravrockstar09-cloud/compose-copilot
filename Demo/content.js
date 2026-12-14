// Local rewrite for Gmail: content script.
// Runs only on mail.google.com and makes no network requests. Text goes to the
// background worker, which talks to 127.0.0.1 only.
(() => {
  "use strict";

  // Gmail's markup is obfuscated and changes now and then. If the toolbar stops
  // appearing, check this selector first in DevTools.
  const COMPOSER = 'div[role="textbox"][g_editable="true"], div[role="textbox"][aria-label*="Message Body"]';
  const MAX_CHARS = 12000;

  const ACTIONS = [
    { id: "fix",    label: "Fix",    key: "Digit1", temp: 0.2, ins: "Correct spelling, grammar and punctuation only. Keep the wording, tone and structure as they are." },
    { id: "clear",  label: "Clearer", key: "Digit2", temp: 0.3, ins: "Make it clearer and easier to read. Tighten loose sentences and fix the flow. Keep the meaning, tone and approximate length." },
    { id: "short",  label: "Shorter", key: "Digit3", temp: 0.3, ins: "Make it about 40% shorter. Remove filler and repetition, and keep every fact, date, name and request." },
    { id: "warm",   label: "Warm",   key: "Digit4", temp: 0.5, ins: "Rewrite in a warm, friendly, personable tone. Stay professional and add no new content." },
    { id: "formal", label: "Formal", key: "Digit5", temp: 0.4, ins: "Rewrite in a formal, polished professional tone." },
    { id: "firm",   label: "Firm",   key: "Digit6", temp: 0.4, ins: "Rewrite so it is direct and firm but polite: clear about what is expected and by when. No aggression." },
  ];

  // ---- UI, inside a closed shadow root so Gmail's CSS can't touch it ----
  const host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;top:0;left:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
<style>
  .p{--bg:#fff;--fg:#1c2226;--mut:#5b666e;--line:#d5dbe0;--chip:#edf0f2;--chiph:#e1e6ea;--acc:#0a6b66;--accfg:#fff;
     position:fixed;box-sizing:border-box;width:min(440px,calc(100vw - 16px));padding:8px;
     font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);background:var(--bg);
     border:1px solid var(--line);border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,.16)}
  @media (prefers-color-scheme:dark){
    .p{--bg:#1e2327;--fg:#e6eaed;--mut:#98a3ab;--line:#374048;--chip:#2a3137;--chiph:#343c43;--acc:#4cc2b9;--accfg:#06211f}}
  [hidden]{display:none!important}
  button{font:inherit;color:inherit;cursor:pointer}
  .chips{display:flex;flex-wrap:wrap;gap:4px}
  .chip{padding:3px 10px;border:0;border-radius:6px;background:var(--chip)}
  .chip:hover{background:var(--chiph)}
  .custom{box-sizing:border-box;width:100%;margin-top:6px;padding:5px 8px;font:inherit;color:var(--fg);
          background:transparent;border:1px solid var(--line);border-radius:6px}
  .out{margin-top:8px;padding:8px;max-height:220px;overflow:auto;white-space:pre-wrap;border-radius:6px;background:var(--chip)}
  .bar{display:flex;align-items:center;gap:6px;margin-top:8px}
  .status{flex:1;color:var(--mut);font-size:12px}
  .btn{padding:3px 10px;border:1px solid var(--line);border-radius:6px;background:transparent}
  .btn.primary{background:var(--acc);border-color:var(--acc);color:var(--accfg)}
  .btn:disabled{opacity:.5;cursor:default}
  :is(button,input):focus-visible{outline:2px solid var(--acc);outline-offset:1px}
</style>
<section class="p" hidden role="dialog" aria-label="Rewrite selected text">
  <div class="chips">${ACTIONS.map((a) => `<button class="chip" data-a="${a.id}" title="Alt+${a.key.slice(-1)}">${a.label}</button>`).join("")}</div>
  <input class="custom" type="text" placeholder="Or describe the change (Alt+J)" spellcheck="false">
  <div class="result" hidden>
    <div class="out" aria-live="polite"></div>
    <div class="bar">
      <span class="status"></span>
      <button class="btn" data-do="discard">Discard</button>
      <button class="btn" data-do="retry">Retry</button>
      <button class="btn primary" data-do="accept">Replace</button>
    </div>
  </div>
</section>`;
  document.documentElement.appendChild(host);

  const $ = (s) => root.querySelector(s);
  const panel = $(".p"), custom = $(".custom"), box = $(".result"), out = $(".out"),
        status = $(".status"), acceptBtn = $('[data-do="accept"]'), discardBtn = $('[data-do="discard"]');

  // ---- State ----
  let session = null;      // { composer, range, sig, text, rect }
  let port = null;
  let result = "";
  let state = "idle";      // idle | busy | ready | error
  let lastAction = null;

  const composerOf = (n) => {
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    return el ? el.closest(COMPOSER) : null;
  };
  const words = (s) => (s.match(/\S+/g) || []).length;

  function rectOf(range, composer) {
    let r = range.getBoundingClientRect();
    if (!r.width && !r.height) r = composer.getBoundingClientRect();
    return { left: r.left, top: r.top, bottom: r.bottom };
  }

  // Selected text, or the whole body above any signature / quoted reply if nothing is selected.
  function capture() {
    const sel = getSelection();
    if (!sel) return null;
    let composer = null, range = null;
    if (sel.rangeCount && !sel.isCollapsed) {
      composer = composerOf(sel.getRangeAt(0).commonAncestorContainer);
      if (composer) range = sel.getRangeAt(0).cloneRange();
    }
    if (!range) {
      composer = composerOf(document.activeElement) || composerOf(sel.anchorNode);
      if (!composer) return null;
      range = document.createRange();
      range.selectNodeContents(composer);
      const stop = composer.querySelector(".gmail_quote, .gmail_signature");
      if (stop) range.setEndBefore(stop);
      sel.removeAllRanges();
      sel.addRange(range.cloneRange());
    }
    const text = sel.toString().replace(/\u00a0/g, " ").trim();
    if (!text) return null;
    return { composer, range, sig: range.toString(), text, rect: rectOf(range, composer) };
  }

  function place(rect) {
    const w = panel.offsetWidth, h = panel.offsetHeight, m = 8;
    let y = rect.bottom + m;
    if (y + h > innerHeight - m) y = Math.max(m, rect.top - h - m);
    panel.style.left = Math.min(Math.max(m, rect.left), Math.max(m, innerWidth - w - m)) + "px";
    panel.style.top = y + "px";
  }

  function show(rect) { panel.hidden = false; place(rect); }

  function close() {
    if (port) { try { port.disconnect(); } catch { /* already closed */ } port = null; }
    session = null; result = ""; state = "idle";
    box.hidden = true; custom.value = ""; panel.hidden = true;
  }

  function setState(s, msg) {
    state = s;
    box.hidden = false;
    acceptBtn.disabled = s !== "ready";
    discardBtn.textContent = s === "busy" ? "Cancel" : "Discard";
    status.textContent =
      s === "busy" ? "Writing locally…" :
      s === "ready" ? `${words(session.text)} → ${words(result)} words. Alt+Enter replaces.` :
      msg || "";
    place(session.rect);
  }

  // ---- Run a rewrite ----
  function run(action) {
    if (!session) session = capture();
    if (!session) { close(); return; }
    if (session.text.length > MAX_CHARS) {
      show(session.rect);
      setState("error", "That selection is too long for the local model's context.");
      return;
    }
    lastAction = action;
    show(session.rect);
    if (port) { try { port.disconnect(); } catch { /* already closed */ } }
    result = ""; out.textContent = "";

    let p;
    try { p = port = chrome.runtime.connect(); }
    catch { setState("error", "The extension was reloaded. Refresh this Gmail tab."); return; }

    setState("busy");
    p.onMessage.addListener((m) => {
      if (p !== port) return;
      if (m.t === "tok") { result += m.v; out.textContent = result; out.scrollTop = out.scrollHeight; }
      else if (m.t === "done") result.trim() ? setState("ready") : setState("error", "The model returned nothing. Try again.");
      else if (m.t === "err") setState("error", m.v);
    });
    p.postMessage({ text: session.text, ins: action.ins, temp: action.temp });
  }

  // ---- Replace, but only if the text is still what was selected ----
  function accept() {
    if (state !== "ready") return;
    let text = result.trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "").trim();
    if (!/^["“]/.test(session.text)) text = text.replace(/^["“]([\s\S]*)["”]$/, "$1");

    const { composer, range, sig } = session;
    if (!range.commonAncestorContainer.isConnected || range.toString() !== sig) {
      navigator.clipboard?.writeText(text).catch(() => {});
      setState("error", "The draft changed after you selected the text, so nothing was replaced. The rewrite is on your clipboard.");
      return;
    }
    composer.focus();
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    text.split("\n").forEach((line, i) => {
      if (i) document.execCommand("insertParagraph");
      if (line) document.execCommand("insertText", false, line);
    });
    close();
  }

  // ---- Wiring ----
  // Show the toolbar when text inside a composer is selected.
  let timer;
  document.addEventListener("selectionchange", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (session) return;                    // a rewrite is open; leave it alone
      const sel = getSelection();
      const c = sel && sel.rangeCount && !sel.isCollapsed && composerOf(sel.getRangeAt(0).commonAncestorContainer);
      if (!c) { panel.hidden = true; return; }
      show(rectOf(sel.getRangeAt(0), c));
    }, 150);
  });

  // Grab the selection before a click on the panel can change it.
  panel.addEventListener("pointerdown", () => { if (!session) session = capture(); }, true);
  $(".chips").addEventListener("mousedown", (e) => e.preventDefault());   // keep the selection visible

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.a) run(ACTIONS.find((a) => a.id === b.dataset.a));
    else if (b.dataset.do === "accept") accept();
    else if (b.dataset.do === "retry" && lastAction) run(lastAction);
    else if (b.dataset.do === "discard") close();
  });

  // A click anywhere else closes the panel.
  document.addEventListener("mousedown", (e) => {
    if (session && !e.composedPath().includes(host)) close();
  }, true);

  // Hotkeys. Alt+Enter, not Ctrl+Enter, because Ctrl+Enter sends the email in Gmail.
  const inComposer = () => !!composerOf(document.activeElement);
  document.addEventListener("keydown", (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const a = ACTIONS.find((x) => x.key === e.code);
      if (a && (session || inComposer())) { e.preventDefault(); e.stopPropagation(); run(a); return; }
      if (e.code === "KeyJ" && (session || inComposer())) {
        e.preventDefault(); e.stopPropagation();
        session = session || capture();
        if (session) { show(session.rect); custom.focus(); }
        return;
      }
      if (e.key === "Enter" && session) { e.preventDefault(); e.stopPropagation(); accept(); return; }
    }
    if (e.key === "Escape" && session) { e.preventDefault(); e.stopPropagation(); close(); }
  }, true);

  // Free-text instruction. Keystrokes stop here so Gmail's single-key shortcuts don't fire.
  custom.addEventListener("keydown", (e) => {
    e.stopPropagation();
    const v = custom.value.trim();
    if (e.key === "Enter" && v) {
      e.preventDefault();
      run({ ins: `Make this change: ${v}`, temp: 0.4 });
    }
  });
  custom.addEventListener("keyup", (e) => e.stopPropagation());
  custom.addEventListener("keypress", (e) => e.stopPropagation());
})();
