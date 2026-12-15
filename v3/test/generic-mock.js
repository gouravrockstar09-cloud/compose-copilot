(() => {
  const params = new URLSearchParams(location.search);
  const localCpu = params.has("localcpu");
  const DRAFTS = {
    1: "Hi Priya,\n\nThe reel is final and the deck is in review. Friday the 18th still holds.\n\nBest,",
    2: "Hi Priya,\n\nConfirming Friday the 18th: the reel is done and the deck is still in review.\n\nBest,",
    3: "Hi Priya,\n\nQuick update: Friday the 18th works. The reel is final and the deck is in review.\n\nBest,",
  };
  const FORMAL =
    "Dear Priya,\n\nThe reel is final and the deck remains in review. Friday the 18th is confirmed.\n\nBest regards,";
  const TOPIC = "Please send the final status update and confirm Friday the 18th.";

  const state = {
    failDraft: Number(params.get("failDraft") || 0),
    failSubject: params.has("failSubject"),
    lastDraftPayload: null,
    lastSubjectPayload: null,
    lastRefinePayload: null,
    draftRequests: [],
    subjectRequests: 0,
    refineRequests: 0,
    reports: [],
    reportRequests: 0,
  };
  window.__fixture = state;

  function stream(port, text, delay, done) {
    let i = 0;
    const timer = setInterval(() => {
      if (port.__closed) {
        clearInterval(timer);
        return;
      }
      if (i >= text.length) {
        clearInterval(timer);
        done();
        return;
      }
      port.__emit({ t: "chunk", v: text.slice(i, i + 5) });
      i += 5;
    }, delay);
  }

  window.chrome = {
    runtime: {
      lastError: null,
      sendMessage(msg, cb) {
        if (msg.type === "status") {
          cb({
            provider: localCpu ? "ollama" : "opencode",
            providerLabel: localCpu ? "Local CPU" : "OpenCode",
            model: localCpu ? "gemma3:4b" : "big-pickle",
            configured: true,
            cloud: !localCpu,
            local: localCpu,
            supportsVariants: !localCpu,
            fallbackEnabled: true,
          });
          return;
        }
        if (msg.type === "subject") {
          state.lastSubjectPayload = msg.payload;
          state.subjectRequests += 1;
          setTimeout(() => {
            if (state.failSubject) {
              state.failSubject = false;
              cb({ ok: false, error: "Simulated subject failure." });
              return;
            }
            cb({
              ok: true,
              subject: "Q4 deck review",
              provider: localCpu ? "Local CPU" : "OpenCode",
              model: localCpu ? "gemma3:4b" : "big-pickle",
              fallback: false,
            });
          }, 70);
          return;
        }
        if (msg.type === "openIssue") {
          state.reportRequests += 1;
          try {
            state.reports.push(JSON.parse(JSON.stringify(msg.report || null)));
          } catch {
            state.reports.push(null);
          }
          cb({ ok: true, mode: "issue" });
          return;
        }
        cb({ ok: false, error: `unknown message ${msg.type}` });
      },
      openOptionsPage() {
        window.__openedOptions = true;
      },
      connect() {
        const listeners = [];
        const disconnectListeners = [];
        const port = {
          __closed: false,
          __emit(msg) {
            if (!port.__closed) for (const fn of listeners) fn(msg);
          },
          onMessage: { addListener(fn) { listeners.push(fn); } },
          onDisconnect: { addListener(fn) { disconnectListeners.push(fn); } },
          disconnect() {
            if (port.__closed) return;
            port.__closed = true;
            for (const fn of disconnectListeners) fn();
          },
          postMessage(msg) {
            if (msg.type === "warmup") {
              setTimeout(() => port.__emit({ t: "warmupDone", skipped: true }), 60);
              return;
            }
            if (msg.type === "draft") {
              state.lastDraftPayload = msg.payload;
              state.draftRequests.push(msg.payload);
              const variant = Number(msg.payload?.variant) || 1;
              const text = DRAFTS[variant] || DRAFTS[1];
              setTimeout(() => {
                if (state.failDraft === variant) {
                  state.failDraft = 0;
                  port.__emit({
                    t: "error",
                    message: "Simulated draft failure. Try again.",
                  });
                  return;
                }
                port.__emit({
                  t: "meta",
                  provider: localCpu ? "Local CPU" : "OpenCode",
                  model: localCpu ? "gemma3:4b" : "big-pickle",
                  fallback: false,
                });
                stream(port, text, 9, () => {
                  port.__emit({
                    t: "done",
                    text,
                    warnings: [],
                    words: text.split(/\s+/).filter(Boolean).length,
                    stats: { tokPerSec: 120, ttftMs: 90 },
                    provider: localCpu ? "Local CPU" : "OpenCode",
                    model: localCpu ? "gemma3:4b" : "big-pickle",
                    fallback: false,
                    variant,
                  });
                });
              }, 120);
              return;
            }
            if (msg.type === "refine") {
              state.lastRefinePayload = msg.payload;
              state.refineRequests += 1;
              const text = FORMAL;
              setTimeout(() => {
                port.__emit({
                  t: "meta",
                  provider: localCpu ? "Local CPU" : "OpenCode",
                  model: localCpu ? "gemma3:4b" : "big-pickle",
                  fallback: false,
                });
                stream(port, text, 8, () => {
                  port.__emit({
                    t: "done",
                    text,
                    warnings: [],
                    words: text.split(/\s+/).filter(Boolean).length,
                    stats: { tokPerSec: 120 },
                    provider: localCpu ? "Local CPU" : "OpenCode",
                    model: localCpu ? "gemma3:4b" : "big-pickle",
                    fallback: false,
                  });
                });
              }, 80);
            }
          },
        };
        return port;
      },
    },
  };
  window.__TOPIC = TOPIC;
})();
