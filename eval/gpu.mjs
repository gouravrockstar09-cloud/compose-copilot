import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDraftMessages, buildGroundMessages } from "../v3/src/prompt.js";
import { ensureSignoff, sanitizeDraft } from "../v3/src/sanitize.js";
import { streamChat } from "../v3/src/providers/ollama.js";
import { friendlyError } from "../v3/src/providers/errors.js";
import { scoreOutput } from "./score.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OLLAMA_BASE = "http://127.0.0.1:11434";

function parseArgs(argv) {
  const args = {};
  for (const raw of argv.slice(2)) {
    if (!raw.startsWith("--")) continue;
    const [key, ...rest] = raw.slice(2).split("=");
    args[key] = rest.length ? rest.join("=") : true;
  }
  return args;
}

function num(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function wordCount(text) {
  return (String(text || "").match(/\S+/g) || []).length;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function safeFileName(value) {
  return String(value || "model").replace(/[^A-Za-z0-9._-]+/g, "_");
}

function sourceText(fixture) {
  return [
    ...(fixture.messages || []).map((m) => m.text),
    fixture.intent || "",
    fixture.subject || "",
  ].join("\n");
}

function cleanDraft(raw, fixture) {
  const clean = sanitizeDraft(raw, {
    sourceText: sourceText(fixture),
    intent: fixture.intent,
    maxWords: 400,
  });
  const text = ensureSignoff(clean.text);
  return {
    text,
    words: wordCount(text),
    warnings: clean.warnings,
  };
}

async function ollamaJson(pathname, body, timeoutMs = 30000) {
  const res = await fetch(`${OLLAMA_BASE}${pathname}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Ollama ${pathname} HTTP ${res.status}`);
  return res.json().catch(() => null);
}

async function showModel(model) {
  try {
    const info = await ollamaJson("/api/show", { model });
    const caps = Array.isArray(info?.capabilities) ? info.capabilities : [];
    const mi = info?.model_info || {};
    let context = null;
    for (const key of Object.keys(mi)) {
      if (key.endsWith(".context_length")) {
        const value = Number(mi[key]);
        if (Number.isFinite(value) && value > 0) {
          context = value;
          break;
        }
      }
    }
    const contextValue =
      context ??
      mi["general.context_length"] ??
      mi["context_length"] ??
      (info?.serving_context_length ? Number(info.serving_context_length) : null) ??
      null;
    return {
      capabilities: caps,
      context: contextValue,
      quantization: mi["general.quantization_level"] || null,
    };
  } catch {
    return null;
  }
}

async function psInfo(model) {
  try {
    const ps = await ollamaJson("/api/ps");
    const list = Array.isArray(ps?.models) ? ps.models : [];
    const found = list.find(
      (m) => m.name === model || m.model === model || m.name?.startsWith(`${model}-`)
    );
    if (!found) return null;
    const size = Number(found.size) || 0;
    const sizeVram = Number(found.size_vram) || 0;
    return {
      name: found.name,
      size,
      sizeVram,
      percent: size ? Math.round((sizeVram / size) * 100) : null,
      context: found.context_length ?? found.context ?? null,
      expiresAt: found.expires_at || null,
    };
  } catch {
    return null;
  }
}

async function unloadModel(model) {
  try {
    await ollamaJson("/api/generate", { model, keep_alive: 0 }, 15000);
  } catch {
    /* ignore */
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const model = String(args.model || "gpt-oss:20b");
  const ctx = num(args.ctx, 32768);
  const think = String(args.think || "low");
  const maxContextTokens = num(args["max-context"], 8000);
  const maxPredict = num(args["max-predict"], 1500);
  const ground = args.ground === undefined ? true : args.ground === "true" || args.ground === true;
  const label = String(args.label || `${safeFileName(model)}-${think}-${Math.round(ctx / 1024)}k`);
  const ids = args.ids ? String(args.ids).split(",").map((s) => s.trim()).filter(Boolean) : null;
  const limit = num(args.limit, 0);

  const all = JSON.parse(await readFile(path.join(__dirname, "fixtures.json"), "utf8"));
  const fixtures = Array.isArray(all) ? all : all.fixtures || [];
  const selected = ids ? fixtures.filter((f) => ids.includes(f.id)) : fixtures;
  const list = limit > 0 ? selected.slice(0, limit) : selected;

  const modelInfo = await showModel(model);
  const started = new Date();
  const stamp = started.toISOString().replace(/[:.]/g, "-");

  console.log(`GPU draft lab - ${model}`);
  console.log(
    `ctx=${ctx} think=${think} max_predict=${maxPredict} max_context=${maxContextTokens} ground=${ground ? "on" : "off"}`
  );
  if (modelInfo) {
    console.log(
      `capabilities=${(modelInfo.capabilities || []).join(",")} context=${modelInfo.context ?? "?"} quant=${modelInfo.quantization ?? "?"}`
    );
  }
  console.log("");

  // Warm-up loads the model at the requested context before scoring.
  let warmup = null;
  try {
    const t0 = Date.now();
    const w = await streamChat({
      baseUrl: OLLAMA_BASE,
      model,
      messages: [{ role: "user", content: "Reply with exactly: OK" }],
      signal: AbortSignal.timeout(180000),
      onChunk: () => {},
      onFirstToken: () => {},
      numCtx: ctx,
      numPredict: 16,
      think,
      keepAlive: "30m",
      numGpu: null,
    });
    warmup = {
      text: w.text,
      totalMs: w.totalMs,
      ttftMs: w.ttftMs,
      stats: w.stats,
      wallMs: Date.now() - t0,
    };
    console.log(
      `warmup: ttft=${w.ttftMs ?? "?"}ms total=${w.totalMs}ms tok/s=${w.stats?.tokPerSec?.toFixed?.(1) ?? "?"}`
    );
  } catch (err) {
    console.log(`warmup failed: ${friendlyError(err, "Ollama")}`);
  }
  const gpuAfterWarmup = await psInfo(model);
  if (gpuAfterWarmup) {
    console.log(
      `gpu: ${gpuAfterWarmup.percent}% (${(gpuAfterWarmup.sizeVram / 1e9).toFixed(2)} / ${(gpuAfterWarmup.size / 1e9).toFixed(2)} GB) ctx=${gpuAfterWarmup.context ?? "?"}`
    );
  } else {
    console.log("gpu: model not reported in /api/ps");
  }
  console.log("");

  const results = [];

  for (let i = 0; i < list.length; i += 1) {
    const fixture = list[i];
    process.stdout.write(`[${i + 1}/${list.length}] ${fixture.id} ... `);
    try {
      const messages = buildDraftMessages({
        kind: fixture.kind,
        subject: fixture.subject,
        messages: fixture.messages || [],
        intent: fixture.intent,
        maxContextTokens,
        replyShape: "cloud",
      });

      const first = await streamChat({
        baseUrl: OLLAMA_BASE,
        model,
        messages,
        signal: AbortSignal.timeout(180000),
        onChunk: () => {},
        onFirstToken: () => {},
        numCtx: ctx,
        numPredict: maxPredict,
        think,
        keepAlive: "30m",
        numGpu: null,
      });

      let raw = first.text;
      let totalMs = first.totalMs;
      let promptTokens = first.stats?.promptTokens || 0;
      let completionTokens = first.stats?.completionTokens || 0;
      let ttftMs = first.ttftMs;
      let cleaned = cleanDraft(raw, fixture);
      let groundMs = null;

      if (ground && cleaned.warnings.length) {
        const groundMessages = buildGroundMessages({
          kind: fixture.kind,
          subject: fixture.subject,
          messages: fixture.messages || [],
          intent: fixture.intent,
          maxContextTokens,
          replyShape: "cloud",
          draft: cleaned.text,
        });
        const second = await streamChat({
          baseUrl: OLLAMA_BASE,
          model,
          messages: groundMessages,
          signal: AbortSignal.timeout(180000),
          onChunk: () => {},
          onFirstToken: () => {},
          numCtx: ctx,
          numPredict: maxPredict,
          think,
          keepAlive: "30m",
          numGpu: null,
        });
        const checked = cleanDraft(second.text, fixture);
        groundMs = second.totalMs;
        totalMs += second.totalMs;
        promptTokens += second.stats?.promptTokens || 0;
        completionTokens += second.stats?.completionTokens || 0;
        if (checked.text && checked.words >= Math.max(20, cleaned.words * 0.5)) {
          raw = second.text;
          cleaned = checked;
        } else {
          cleaned.warnings.push("Fact-check pass returned too little; using the first draft.");
        }
      }

      const score = scoreOutput(
        { raw, text: cleaned.text, warnings: cleaned.warnings },
        fixture
      );
      const result = {
        id: fixture.id,
        kind: fixture.kind,
        ok: true,
        pass: score.pass,
        failures: score.failures,
        ttftMs,
        totalMs,
        groundMs,
        words: cleaned.words,
        text: cleaned.text,
        warnings: cleaned.warnings,
        stats: {
          promptTokens,
          completionTokens,
          tokPerSec:
            completionTokens && totalMs
              ? completionTokens / (totalMs / 1000)
              : null,
          evalTokPerSec: first.stats?.tokPerSec ?? null,
        },
        score,
      };
      results.push(result);
      console.log(
        `${score.pass ? "PASS" : "FAIL"} ttft=${ttftMs ?? "?"}ms total=${totalMs}ms ` +
          `words=${cleaned.words}${score.failures.length ? ` [${score.failures.join(", ")}]` : ""}`
      );
    } catch (err) {
      const message = friendlyError(err, "Ollama");
      results.push({
        id: fixture.id,
        kind: fixture.kind,
        ok: false,
        pass: false,
        error: message,
      });
      console.log(`ERROR ${message}`);
    }
  }

  const passed = results.filter((r) => r.pass).length;
  const gpuFinal = await psInfo(model);
  await unloadModel(model);
  const finished = new Date();
  const report = {
    label,
    provider: "Local GPU (Ollama)",
    baseUrl: OLLAMA_BASE,
    model,
    ctx,
    think,
    ground,
    maxContextTokens,
    maxPredict,
    startedAt: started.toISOString(),
    finishedAt: finished.toISOString(),
    passed,
    total: results.length,
    modelInfo,
    warmup,
    gpuAfterWarmup,
    gpuFinal,
    results,
  };

  const outDir = path.join(__dirname, "results");
  await mkdir(outDir, { recursive: true });
  const base = `${stamp}-gpu-${safeFileName(label)}`;
  const jsonPath = path.join(outDir, `${base}.json`);
  const mdPath = path.join(outDir, `${base}.md`);
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const lines = [];
  lines.push(`# GPU draft lab - ${label}`);
  lines.push("");
  lines.push(`- Provider: Local GPU (Ollama)`);
  lines.push(`- Model: \`${model}\``);
  lines.push(`- Context: ${ctx}`);
  lines.push(`- Thinking: ${think}`);
  lines.push(`- Grounding pass: ${ground ? "on" : "off"}`);
  lines.push(`- max context tokens: ${maxContextTokens}`);
  lines.push(`- max_predict: ${maxPredict}`);
  lines.push(`- Started: ${started.toISOString()}`);
  if (gpuFinal) {
    lines.push(
      `- GPU after run: ${gpuFinal.percent}% (${(gpuFinal.sizeVram / 1e9).toFixed(2)} / ${(gpuFinal.size / 1e9).toFixed(2)} GB)`
    );
  }
  if (warmup) {
    lines.push(
      `- Warmup: ${warmup.ttftMs ?? "?"} ms TTFT, ${warmup.totalMs} ms total, ${warmup.stats?.tokPerSec?.toFixed?.(1) ?? "?"} tok/s`
    );
  }
  lines.push("");
  lines.push(`**Result: ${passed}/${results.length} pass.**`);
  lines.push("");
  lines.push("| # | id | pass | TTFT ms | total ms | words | tok/s | failures |");
  lines.push("|---|----|------|---------|----------|-------|-------|----------|");
  results.forEach((r, i) => {
    lines.push(
      `| ${i + 1} | ${r.id} | ${r.pass ? "yes" : "no"} | ${r.ttftMs ?? ""} | ${r.totalMs ?? ""} | ${r.words ?? ""} | ${r.stats?.tokPerSec?.toFixed?.(1) ?? ""} | ${(r.failures || [r.error || ""]).join("; ")} |`
    );
  });
  lines.push("");
  lines.push("## Drafts");
  for (const r of results) {
    lines.push("");
    lines.push(`### ${r.id}`);
    if (!r.ok) {
      lines.push("");
      lines.push(`Error: ${r.error}`);
      continue;
    }
    lines.push("");
    lines.push("```text");
    lines.push(r.text);
    lines.push("```");
    if (r.failures?.length) {
      lines.push("");
      lines.push(`Failures: ${r.failures.join("; ")}`);
    }
  }
  await writeFile(mdPath, `${lines.join("\n")}\n`, "utf8");

  const ttfts = results.map((r) => r.ttftMs).filter(Number.isFinite);
  const totals = results.map((r) => r.totalMs).filter(Number.isFinite);
  const tok = results.map((r) => r.stats?.tokPerSec).filter(Number.isFinite);
  console.log("");
  console.log(`RESULT ${passed}/${results.length} pass`);
  console.log(
    `median TTFT ${median(ttfts) ?? "?"} ms | median total ${median(totals) ?? "?"} ms | median tok/s ${median(tok)?.toFixed?.(1) ?? "?"}`
  );
  if (gpuFinal) {
    console.log(
      `GPU ${gpuFinal.percent}% (${(gpuFinal.sizeVram / 1e9).toFixed(2)} / ${(gpuFinal.size / 1e9).toFixed(2)} GB)`
    );
  }
  console.log(`wrote ${jsonPath}`);
  console.log(`wrote ${mdPath}`);
}

main().catch((err) => {
  console.error(friendlyError(err, "Ollama"));
  process.exit(1);
});
