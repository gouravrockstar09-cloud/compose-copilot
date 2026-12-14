import { CONFIG, REFINE_INSTRUCTIONS } from "./config.js";
import {
  buildDraftMessages,
  buildExpandMessages,
  buildGroundMessages,
  buildRefineMessages,
} from "./prompt.js";
import { sanitizeDraft } from "./sanitize.js";

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
    this.status = status;
    this.body = body;
  }
}

function errorMessage(err) {
  if (err?.name === "HttpError") {
    if (err.status === 403) {
      const origin = `chrome-extension://${chrome.runtime.id}`;
      return `Ollama refused the extension origin. Set OLLAMA_ORIGINS=${origin} (or chrome-extension://*) and restart Ollama.`;
    }
    if (err.status === 404) {
      return "Model gpt-oss-64k:latest is not installed. Create or pull the tag, then retry.";
    }
    if (err.status === 500) {
      return "Ollama could not load the model. Free GPU memory or lower num_ctx, then retry.";
    }
    return `Ollama returned ${err.status}${err.body ? `: ${String(err.body).slice(0, 160)}` : ""}`;
  }
  if (err?.name === "AbortError" || /aborted/i.test(err?.message || "")) {
    return "Ollama didn't respond in time. Check ollama ps and retry.";
  }
  if (/Failed to fetch|fetch failed|ECONNREFUSED/i.test(err?.message || "")) {
    return "Can't reach Ollama at 127.0.0.1:11434 — is it running?";
  }
  return err?.message || "Something went wrong talking to Ollama.";
}

function requestBody({ messages, stream, numPredict, think = CONFIG.think }) {
  return {
    model: CONFIG.model,
    stream,
    think: think === "off" ? false : think,
    keep_alive: CONFIG.keepAlive,
    options: {
      num_ctx: CONFIG.numCtx,
      temperature: CONFIG.temperature,
      top_p: CONFIG.topP,
      ...(numPredict ? { num_predict: numPredict } : {}),
    },
    messages,
  };
}

function statsFromFinal(j) {
  return {
    promptEvalCount: j?.prompt_eval_count ?? null,
    promptEvalCachedCount: j?.prompt_eval_cached_count ?? null,
    promptEvalMs: j?.prompt_eval_duration ? Math.round(j.prompt_eval_duration / 1e6) : null,
    evalCount: j?.eval_count ?? null,
    evalMs: j?.eval_duration ? Math.round(j.eval_duration / 1e6) : null,
    loadMs: j?.load_duration ? Math.round(j.load_duration / 1e6) : null,
    tokPerSec: j?.eval_count && j?.eval_duration ? j.eval_count / (j.eval_duration / 1e9) : null,
  };
}

/**
 * One streaming generation. Returns the full text and final metrics.
 */
async function streamChat({ messages, signal, onChunk, onFirstToken, think = CONFIG.think }) {
  const started = Date.now();
  const res = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      requestBody({ messages, stream: true, numPredict: CONFIG.numPredict, think })
    ),
    signal,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new HttpError(res.status, body);
  }

  let text = "";
  let stats = {};
  let ttftMs = null;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let pending = "";
  let flushTimer = null;

  const flush = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (pending) {
      const v = pending;
      pending = "";
      onChunk(v);
    }
  };

  const queue = (chunk) => {
    pending += chunk;
    if (!flushTimer) flushTimer = setTimeout(flush, 40);
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        let j;
        try {
          j = JSON.parse(line);
        } catch {
          continue;
        }
        if (j.error) throw new Error(j.error);
        if (j.message?.content) {
          if (ttftMs === null) {
            ttftMs = Date.now() - started;
            onFirstToken?.();
          }
          text += j.message.content;
          queue(j.message.content);
        }
        if (j.done) stats = statsFromFinal(j);
      }
    }
    flush();
    return { text, stats, ttftMs, totalMs: Date.now() - started };
  } finally {
    flush();
  }
}

async function warmup({ messages, signal }) {
  const res = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(requestBody({ messages, stream: false, numPredict: 1, think: CONFIG.think })),
    signal,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new HttpError(res.status, body);
  }
  const j = await res.json();
  return { stats: statsFromFinal(j) };
}

chrome.runtime.onConnect.addListener((port) => {
  let closed = false;
  let handled = false;
  let controller = null;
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

  const stop = () => {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  };

  port.onDisconnect.addListener(() => {
    closed = true;
    controller?.abort();
    stop();
  });

  port.onMessage.addListener(async (msg) => {
    if (handled) return;
    handled = true;
    controller = new AbortController();
    const signal = controller.signal;
    const firstTimer = setTimeout(() => controller.abort(), CONFIG.firstTokenTimeoutMs);
    const totalTimer = setTimeout(() => controller.abort(), CONFIG.totalTimeoutMs);
    const clearRequestTimers = () => {
      clearTimeout(firstTimer);
      clearTimeout(totalTimer);
    };

    try {
      if (msg?.type === "warmup") {
        const payload = msg.payload || {};
        const messages = buildDraftMessages({
          kind: payload.kind,
          subject: payload.subject,
          messages: payload.messages,
          intent: "__warmup__",
          draftSoFar: payload.draftSoFar,
          maxContextTokens: payload.maxContextTokens,
        });
        const result = await warmup({ messages, signal });
        post({ t: "warmupDone", stats: result.stats });
        return;
      }

      if (msg?.type === "draft") {
        const payload = msg.payload || {};
        const messages = buildDraftMessages({
          kind: payload.kind,
          subject: payload.subject,
          messages: payload.messages,
          intent: payload.intent,
          draftSoFar: payload.draftSoFar,
          maxContextTokens: payload.maxContextTokens,
        });
        const sourceText = [
          ...(payload.messages || []).map((m) => m.text),
          payload.intent || "",
          payload.draftSoFar || "",
        ].join("\n");

        const raw = await streamChat({
          messages,
          signal,
          onChunk: (v) => post({ t: "chunk", v }),
          onFirstToken: () => {
            clearTimeout(firstTimer);
            post({ t: "firstToken" });
          },
        });
        const clean = sanitizeDraft(raw.text, {
          sourceText,
          intent: payload.intent,
          maxWords: CONFIG.maxDraftWords,
        });
        if (!clean.text) {
          post({ t: "error", message: "The model returned nothing. Try again." });
          return;
        }

        let finalText = clean.text;
        let finalWarnings = [...clean.warnings];
        let finalWords = clean.words;
        let finalStats = raw.stats;
        let groundMs = null;
        let grounded = false;

        if (CONFIG.groundDrafts && clean.warnings.length > 0) {
          post({ t: "phase", phase: "grounding" });
          try {
            const groundMessages = buildGroundMessages({
              ...payload,
              draft: clean.text,
            });
            const groundRaw = await streamChat({
              messages: groundMessages,
              signal,
              onChunk: () => {},
              onFirstToken: () => {},
              think: "low",
            });
            const groundClean = sanitizeDraft(groundRaw.text, {
              sourceText,
              intent: payload.intent,
              maxWords: CONFIG.maxDraftWords,
            });
            if (groundClean.text && groundClean.words >= Math.max(20, clean.words * 0.5)) {
              finalText = groundClean.text;
              finalWarnings = [...groundClean.warnings];
              finalWords = groundClean.words;
              finalStats = groundRaw.stats;
              groundMs = groundRaw.totalMs;
              grounded = true;
            } else {
              finalWarnings.push("Fact-check pass returned too little; using the first draft.");
            }
          } catch {
            if (!signal.aborted) {
              finalWarnings.push("Fact-check pass failed; using the first draft.");
            }
          }
        }

        post({
          t: "done",
          text: finalText,
          warnings: finalWarnings,
          words: finalWords,
          stats: finalStats,
          ttftMs: raw.ttftMs,
          totalMs: raw.totalMs + (groundMs || 0),
          grounded,
          groundMs,
        });
        return;
      }

      if (msg?.type === "refine") {
        const payload = msg.payload || {};

        if (payload.action === "detailed") {
          const ctx = payload.context || {};
          const messages = buildExpandMessages({
            kind: ctx.kind,
            subject: ctx.subject,
            messages: ctx.messages,
            intent: ctx.intent,
            draftSoFar: ctx.draftSoFar,
            maxContextTokens: ctx.maxContextTokens,
            draft: payload.draft,
          });
          const sourceText = [
            ...(ctx.messages || []).map((m) => m.text),
            ctx.intent || "",
            payload.draft || "",
          ].join("\n");
          const raw = await streamChat({
            messages,
            signal,
            onChunk: (v) => post({ t: "chunk", v }),
            onFirstToken: () => {
              clearTimeout(firstTimer);
              post({ t: "firstToken" });
            },
          });
          const clean = sanitizeDraft(raw.text, {
            sourceText,
            intent: ctx.intent || "",
            maxWords: CONFIG.maxDraftWords,
          });
          const originalWords = (String(payload.draft || "").match(/\S+/g) || []).length;
          if (!clean.text) {
            post({ t: "error", message: "The model returned nothing. Try again." });
            return;
          }
          if (clean.words < originalWords * 1.1) {
            post({
              t: "done",
              text: payload.draft,
              warnings: [...clean.warnings, "Expansion didn't add detail; kept the original."],
              words: originalWords,
              stats: raw.stats,
              ttftMs: raw.ttftMs,
              totalMs: raw.totalMs,
            });
            return;
          }

          let expandedText = clean.text;
          let expandedWarnings = [...clean.warnings];
          let expandedWords = clean.words;
          let expandedStats = raw.stats;
          let expandGroundMs = null;

          // Expansions tend to assert tense/status details; fact-check the
          // expanded draft against the same thread before replacing anything.
          post({ t: "phase", phase: "grounding" });
          try {
            const groundMessages = buildGroundMessages({
              ...ctx,
              draft: clean.text,
            });
            const groundRaw = await streamChat({
              messages: groundMessages,
              signal,
              onChunk: () => {},
              onFirstToken: () => {},
              think: "low",
            });
            const groundClean = sanitizeDraft(groundRaw.text, {
              sourceText,
              intent: ctx.intent || "",
              maxWords: CONFIG.maxDraftWords,
            });
            if (groundClean.text && groundClean.words >= originalWords * 1.1) {
              expandedText = groundClean.text;
              expandedWarnings = [...groundClean.warnings];
              expandedWords = groundClean.words;
              expandedStats = groundRaw.stats;
              expandGroundMs = groundRaw.totalMs;
            } else {
              expandedWarnings.push("Fact-check pass returned too little; kept the expanded draft.");
            }
          } catch {
            if (!signal.aborted) {
              expandedWarnings.push("Fact-check pass failed; kept the expanded draft.");
            }
          }

          post({
            t: "done",
            text: expandedText,
            warnings: expandedWarnings,
            words: expandedWords,
            stats: expandedStats,
            ttftMs: raw.ttftMs,
            totalMs: raw.totalMs + (expandGroundMs || 0),
          });
          return;
        }

        const instruction = payload.instruction || REFINE_INSTRUCTIONS[payload.action];
        if (!instruction) {
          post({ t: "error", message: "Unknown rewrite action." });
          return;
        }
        const messages = buildRefineMessages({
          draft: payload.draft,
          instruction,
        });
        const raw = await streamChat({
          messages,
          signal,
          onChunk: (v) => post({ t: "chunk", v }),
          onFirstToken: () => {
            clearTimeout(firstTimer);
            post({ t: "firstToken" });
          },
        });
        const clean = sanitizeDraft(raw.text, {
          sourceText: payload.draft || "",
          intent: payload.instruction || "",
          maxWords: CONFIG.maxDraftWords,
        });
        if (!clean.text) {
          post({ t: "error", message: "The model returned nothing. Try again." });
          return;
        }
        post({
          t: "done",
          text: clean.text,
          warnings: clean.warnings,
          words: clean.words,
          stats: raw.stats,
          ttftMs: raw.ttftMs,
          totalMs: raw.totalMs,
        });
        return;
      }

      post({ t: "error", message: "Unknown request." });
    } catch (err) {
      if (closed) return;
      if (err?.name === "AbortError") {
        post({ t: "error", message: "Ollama didn't respond in time. Check ollama ps and retry." });
        return;
      }
      post({ t: "error", message: errorMessage(err) });
    } finally {
      clearRequestTimers();
      stop();
    }
  });
});
