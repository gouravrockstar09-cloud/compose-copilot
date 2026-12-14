import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../src/config.js";
import { buildDraftMessages, buildGroundMessages } from "../src/prompt.js";
import { sanitizeDraft } from "../src/sanitize.js";
import { scoreOutput } from "./score.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = {};
  for (const raw of argv.slice(2)) {
    if (!raw.startsWith("--")) continue;
    const [k, ...rest] = raw.slice(2).split("=");
    args[k] = rest.length ? rest.join("=") : true;
  }
  return args;
}

function num(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

async function jsonFetch(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { res, body };
}

function median(values) {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function warmup({ model, numCtx, keepAlive, numGpu }) {
  const t = Date.now();
  const { res, body } = await jsonFetch(`${CONFIG.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      keep_alive: keepAlive,
      options: {
        num_ctx: numCtx,
        num_predict: 1,
        ...(numGpu !== null && numGpu !== undefined ? { num_gpu: numGpu } : {}),
      },
      messages: [{ role: "user", content: "hi" }],
    }),
  });
  if (!res.ok) {
    throw new Error(`warmup HTTP ${res.status}: ${String(body).slice(0, 200)}`);
  }
  return {
    totalMs: Date.now() - t,
    loadMs: body?.load_duration ? Math.round(body.load_duration / 1e6) : null,
    promptEvalMs: body?.prompt_eval_duration ? Math.round(body.prompt_eval_duration / 1e6) : null,
  };
}

async function chat({
  model,
  messages,
  numCtx,
  think,
  temperature,
  topP,
  numPredict,
  keepAlive,
  numGpu,
}) {
  const started = Date.now();
  const controller = new AbortController();
  let firstTokenTimer = null;
  let totalTimer = null;
  let ttft = null;
  let text = "";
  let stats = {};
  let abortedFor = null;

  const clearTimers = () => {
    if (firstTokenTimer) clearTimeout(firstTokenTimer);
    if (totalTimer) clearTimeout(totalTimer);
  };

  firstTokenTimer = setTimeout(() => {
    abortedFor = "first-token-timeout";
    controller.abort();
  }, CONFIG.firstTokenTimeoutMs);
  totalTimer = setTimeout(() => {
    abortedFor = "total-timeout";
    controller.abort();
  }, CONFIG.totalTimeoutMs);

  try {
    const body = {
      model,
      stream: true,
      keep_alive: keepAlive,
      ...(think === "off" ? { think: false } : { think }),
      options: {
        num_ctx: numCtx,
        temperature,
        top_p: topP,
        ...(numPredict ? { num_predict: numPredict } : {}),
        ...(numGpu !== null && numGpu !== undefined ? { num_gpu: numGpu } : {}),
      },
      messages,
    };

    const res = await fetch(`${CONFIG.ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      clearTimers();
      return {
        ok: false,
        error: `HTTP ${res.status}: ${errText.slice(0, 300)}`,
        status: res.status,
        text: "",
        ttftMs: null,
        totalMs: Date.now() - started,
        metrics: {},
      };
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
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
          if (ttft === null) {
            ttft = Date.now() - started;
            if (firstTokenTimer) clearTimeout(firstTokenTimer);
            firstTokenTimer = null;
          }
          text += j.message.content;
        }
        if (j.done) {
          stats = {
            promptEvalCount: j.prompt_eval_count ?? null,
            promptEvalCachedCount: j.prompt_eval_cached_count ?? null,
            promptEvalMs: j.prompt_eval_duration ? Math.round(j.prompt_eval_duration / 1e6) : null,
            evalCount: j.eval_count ?? null,
            evalMs: j.eval_duration ? Math.round(j.eval_duration / 1e6) : null,
            loadMs: j.load_duration ? Math.round(j.load_duration / 1e6) : null,
            tokPerSec: j.eval_count && j.eval_duration ? j.eval_count / (j.eval_duration / 1e9) : null,
          };
        }
      }
    }
    clearTimers();
    return {
      ok: true,
      error: null,
      text,
      ttftMs: ttft,
      totalMs: Date.now() - started,
      metrics: stats,
      abortedFor,
    };
  } catch (err) {
    clearTimers();
    return {
      ok: false,
      error: abortedFor ? `${abortedFor}: ${err.message}` : err.message,
      text,
      ttftMs: ttft,
      totalMs: Date.now() - started,
      metrics: stats,
      abortedFor,
    };
  }
}

async function getPs() {
  try {
    const { res, body } = await jsonFetch(`${CONFIG.ollamaUrl}/api/ps`);
    if (!res.ok) return null;
    return (body?.models || []).map((m) => ({
      name: m.name,
      size: m.size,
      sizeVram: m.size_vram,
      contextLength: m.context_length,
      runner: m.runner,
    }));
  } catch {
    return null;
  }
}

function mdEscape(s) {
  return String(s ?? "").replace(/\|/g, "\\|");
}

async function main() {
  const args = parseArgs(process.argv);
  const label = String(args.label || "baseline");
  const model = String(args.model || CONFIG.model);
  const numCtx = num(args.ctx, CONFIG.numCtx);
  const maxContextTokens = num(args["max-context-tokens"], CONFIG.maxContextTokens);
  const think = String(args.think || CONFIG.think);
  const temperature = num(args.temperature, CONFIG.temperature);
  const topP = num(args["top-p"], CONFIG.topP);
  const numPredict = num(args["num-predict"], CONFIG.numPredict);
  const numGpu =
    args["num-gpu"] === undefined || args["num-gpu"] === ""
      ? null
      : Number(args["num-gpu"]);
  const extra = args.extra ? String(args.extra) : "";
  const ground = args.ground === undefined ? CONFIG.groundDrafts : args.ground !== "false";
  const cold = Boolean(args.cold);
  const limit = args.limit ? num(args.limit, 0) : 0;
  const ids = args.ids ? String(args.ids).split(",").map((s) => s.trim()).filter(Boolean) : null;

  if (!["low", "medium", "high", "off"].includes(think)) {
    throw new Error("--think must be low, medium, high or off");
  }

  const fixturesPath = path.join(__dirname, "fixtures.json");
  let fixtures = JSON.parse(await readFile(fixturesPath, "utf8"));
  if (ids) fixtures = fixtures.filter((f) => ids.includes(f.id));
  if (limit) fixtures = fixtures.slice(0, limit);

  const psBefore = await getPs();
  let warm = null;
  if (!cold) {
    try {
      warm = await warmup({ model, numCtx, keepAlive: CONFIG.keepAlive, numGpu });
      console.log(`warmup: ${warm.totalMs} ms (load ${warm.loadMs ?? "?"} ms)`);
    } catch (err) {
      console.error(`warmup failed: ${err.message}`);
      process.exitCode = 1;
      return;
    }
  }

  const startedAt = new Date().toISOString();
  const results = [];
  for (let i = 0; i < fixtures.length; i += 1) {
    const fixture = fixtures[i];
    const messages = buildDraftMessages({
      kind: fixture.kind,
      subject: fixture.subject,
      messages: fixture.messages,
      intent: fixture.intent,
      maxContextTokens,
    });
    if (extra) messages[1].content += `\n\n${extra}`;
    const sourceText = [
      ...(fixture.messages || []).map((m) => m.text),
      fixture.intent,
    ].join("\n");

    process.stdout.write(`[${i + 1}/${fixtures.length}] ${fixture.id} ... `);
    const res = await chat({
      model,
      messages,
      numCtx,
      think,
      temperature,
      topP,
      numPredict,
      keepAlive: CONFIG.keepAlive,
      numGpu,
    });

    if (!res.ok) {
      console.log(`ERROR ${res.error}`);
      results.push({
        id: fixture.id,
        kind: fixture.kind,
        ok: false,
        error: res.error,
        ttftMs: res.ttftMs,
        totalMs: res.totalMs,
        metrics: res.metrics,
      });
      continue;
    }

    const clean = sanitizeDraft(res.text, {
      sourceText,
      intent: fixture.intent,
      maxWords: CONFIG.maxDraftWords,
    });

    let finalRaw = res.text;
    let finalClean = clean;
    let groundMs = null;
    let groundStats = null;
    let grounded = false;

    if (ground && clean.text && clean.warnings.length > 0) {
      try {
        const groundMessages = buildGroundMessages({
          kind: fixture.kind,
          subject: fixture.subject,
          messages: fixture.messages,
          intent: fixture.intent,
          maxContextTokens,
          draft: clean.text,
        });
        const gr = await chat({
          model,
          messages: groundMessages,
          numCtx,
          think: "low",
          temperature,
          topP,
          numPredict,
          keepAlive: CONFIG.keepAlive,
          numGpu,
        });
        if (gr.ok) {
          const gClean = sanitizeDraft(gr.text, {
            sourceText,
            intent: fixture.intent,
            maxWords: CONFIG.maxDraftWords,
          });
          if (gClean.text && gClean.words >= Math.max(20, clean.words * 0.5)) {
            finalRaw = gr.text;
            finalClean = gClean;
            groundMs = gr.totalMs;
            groundStats = gr.metrics;
            grounded = true;
          } else {
            finalClean = {
              ...clean,
              warnings: [...clean.warnings, "Fact-check pass returned too little; using the first draft."],
            };
          }
        } else {
          finalClean = {
            ...clean,
            warnings: [...clean.warnings, `Fact-check pass failed: ${gr.error}`],
          };
        }
      } catch (err) {
        finalClean = {
          ...clean,
          warnings: [...clean.warnings, `Fact-check pass failed: ${err.message}`],
        };
      }
    }

    const score = scoreOutput(
      { raw: finalRaw, text: finalClean.text, warnings: finalClean.warnings },
      fixture
    );
    const totalMs = res.totalMs + (groundMs || 0);

    console.log(
      `${score.pass ? "PASS" : "FAIL"} ttft=${res.ttftMs ?? "?"}ms total=${totalMs}ms ` +
        `ground=${groundMs ?? 0}ms ` +
        `tok/s=${(groundStats || res.metrics).tokPerSec ? (groundStats || res.metrics).tokPerSec.toFixed(1) : "?"} ` +
        `words=${finalClean.words}${score.failures.length ? ` [${score.failures.join(", ")}]` : ""}`
    );

    results.push({
      id: fixture.id,
      kind: fixture.kind,
      subject: fixture.subject,
      intent: fixture.intent,
      ok: true,
      raw: finalRaw,
      text: finalClean.text,
      draft: clean.text,
      grounded,
      groundMs,
      warnings: finalClean.warnings,
      words: finalClean.words,
      score,
      ttftMs: res.ttftMs,
      totalMs,
      metrics: groundStats || res.metrics,
      draftMetrics: res.metrics,
      promptMessages: messages,
    });
  }

  const psAfter = await getPs();
  const concludedAt = new Date().toISOString();
  const passed = results.filter((r) => r.ok && r.score?.pass).length;
  const total = results.length;
  const ttfts = results.filter((r) => r.ok).map((r) => r.ttftMs);
  const totals = results.filter((r) => r.ok).map((r) => r.totalMs);
  const tps = results.filter((r) => r.ok).map((r) => r.metrics?.tokPerSec).filter(Number.isFinite);

  const summary = {
    label,
    startedAt,
    concludedAt,
    config: {
      model,
      numCtx,
      maxContextTokens,
      think,
      temperature,
      topP,
      numPredict,
      keepAlive: CONFIG.keepAlive,
      numGpu,
      ground,
      cold,
    },
    warmup: warm,
    psBefore,
    psAfter,
    passed,
    total,
    medianTtftMs: median(ttfts),
    medianTotalMs: median(totals),
    medianTokPerSec: median(tps),
  };

  console.log("");
  console.log(`RESULT ${passed}/${total} pass`);
  console.log(`median TTFT ${summary.medianTtftMs} ms | median total ${summary.medianTotalMs} ms | median tok/s ${summary.medianTokPerSec?.toFixed?.(1) ?? "?"}`);
  if (psAfter?.[0]) {
    console.log(`model: ${psAfter[0].name} ctx=${psAfter[0].contextLength} vram=${psAfter[0].sizeVram} size=${psAfter[0].size}`);
  }

  const outDir = path.join(__dirname, "results");
  await mkdir(outDir, { recursive: true });
  const stamp = startedAt.replace(/[:.]/g, "-");
  const base = `${stamp}-${label.replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
  const jsonPath = path.join(outDir, `${base}.json`);
  const mdPath = path.join(outDir, `${base}.md`);

  await writeFile(jsonPath, JSON.stringify({ summary, results }, null, 2), "utf8");

  const lines = [];
  lines.push(`# Draft lab — ${label}`);
  lines.push("");
  lines.push(`- Started: ${startedAt}`);
  lines.push(`- Model: \`${model}\``);
  lines.push(`- num_ctx: ${numCtx}`);
  lines.push(`- max context tokens: ${maxContextTokens}`);
  lines.push(`- think: ${think}`);
  lines.push(`- temperature: ${temperature}`);
  lines.push(`- top_p: ${topP}`);
  lines.push(`- num_predict: ${numPredict}`);
  lines.push(`- num_gpu: ${numGpu === null ? "default" : numGpu}`);
  lines.push(`- grounding pass: ${ground ? "on" : "off"}`);
  lines.push(`- warmup: ${warm ? `${warm.totalMs} ms (load ${warm.loadMs ?? "?"} ms)` : "skipped/cold"}`);
  if (psAfter?.[0]) {
    lines.push(`- loaded: ctx ${psAfter[0].contextLength}, VRAM ${psAfter[0].sizeVram}, size ${psAfter[0].size}`);
  }
  lines.push("");
  lines.push(`**Result: ${passed}/${total} pass.** Median TTFT ${summary.medianTtftMs ?? "?"} ms, median total ${summary.medianTotalMs ?? "?"} ms.`);
  lines.push("");
  lines.push("| # | id | kind | pass | TTFT ms | total ms | tok/s | words | failures |");
  lines.push("|---|----|------|------|---------|----------|-------|-------|----------|");
  results.forEach((r, i) => {
    const m = r.metrics || {};
    lines.push(
      `| ${i + 1} | ${mdEscape(r.id)} | ${r.kind} | ${r.score?.pass ? "yes" : "no"} | ` +
        `${r.ttftMs ?? "?"} | ${r.totalMs ?? "?"} | ${m.tokPerSec ? m.tokPerSec.toFixed(1) : "?"} | ` +
        `${r.words ?? "?"} | ${mdEscape(r.score?.failures?.join("; ") || (r.error ? r.error : ""))} |`
    );
  });
  lines.push("");
  lines.push("## Drafts");
  for (const r of results) {
    lines.push("");
    lines.push(`### ${r.id}`);
    lines.push("");
    lines.push(`Intent: ${r.intent}`);
    if (r.error) {
      lines.push("");
      lines.push(`ERROR: ${r.error}`);
      continue;
    }
    lines.push("");
    lines.push("```text");
    lines.push(r.text);
    lines.push("```");
    if (r.score) {
      lines.push("");
      lines.push(
        `Facts: ${r.score.mustUse.map((x) => `${x.fact}=${x.present ? "yes" : "NO"}`).join(", ")}`
      );
      lines.push(
        `Forbidden: ${r.score.mustNot.map((x) => `${x.fact}=${x.present ? "PRESENT" : "ok"}`).join(", ")}`
      );
      if (r.score.unknownNumbers.length) lines.push(`Unknown numbers: ${r.score.unknownNumbers.join(", ")}`);
      if (r.warnings.length) lines.push(`Warnings: ${r.warnings.join("; ")}`);
    }
  }
  lines.push("");
  await writeFile(mdPath, lines.join("\n"), "utf8");
  console.log(`wrote ${path.relative(ROOT, jsonPath)}`);
  console.log(`wrote ${path.relative(ROOT, mdPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
